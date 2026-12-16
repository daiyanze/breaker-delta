/**
 * The enrich step (M2-04, #45): fetch the text of a few evidence pages for
 * each wave the select step chose, so the summarize call reads more than
 * titles and excerpts.
 *
 * 1. **Waves.** The `selected` list of this slot's select output, in order.
 *    Waves left waiting are not fetched.
 * 2. **Pages.** For each wave, at most `enrichPagesPerTopic` of the echoes
 *    summarize will offer (first seen in this slot or earlier), one per
 *    fetch group first, oldest first (`pickPages`), then the rest oldest
 *    first.
 * 3. **Budget.** At most `enrichPagesPerRun` fetches in the run, failed ones
 *    included, given out in select's order; the waves after it is spent get
 *    no page, and are listed in `noBudget` (#663). Each page is one attempt of `fetchTimeoutSeconds`, reading at
 *    most `enrichPageMaxKB` and keeping at most `enrichPageMaxChars` of text
 *    (`fetchPage`).
 * 4. **Store.** A wave with at least one page read gets the blob
 *    `enrichKey(slot, topicId)`: each page's echo id and text. A wave with
 *    none is `unread`, and summarize writes it from titles and excerpts,
 *    marked as without source text (`summaries.source_text_read`). A failed
 *    fetch never fails the step.
 * 5. **Images** (ADR 0031), only while `newsImages` is on and the echo's
 *    group is not in `newsImagesOffGroups`: a page whose robots rules refuse
 *    image previews clears its echo's image, even the feed's; else a valid
 *    `og:image` (or `twitter:image`) replaces it, after one `HEAD` check
 *    while `newsImageChecksPerRun` lasts. Read from the same fetch: no page
 *    is fetched for an image. The address goes to the database only.
 *
 * Fetched content is data (invariant 6): the text goes to the blob only,
 * under `raw/<slot>/`, so retention removes it with the scan's raw responses
 * (`rawRetentionDays`), and from there only into summarize's tool-less model
 * call. The output holds topic ids and counts, never URLs, text or fetch
 * errors.
 *
 * With no summarize model the step is skipped, as summarize is: no page is
 * fetched that nothing would read. A run has none when the summarize chain
 * in settings is empty and has no job queue (ADR 0025), or when there is no
 * summarize prompt (`model.ts`, #42), unless `MODEL_DRIVER=fake`. With the
 * queue configured the step runs even while the runner is away or a job
 * waits, so it may read pages summarize does not use that run (bounded by
 * `enrichPagesPerRun`).
 *
 * A retried or resumed attempt fetches again and replaces the blobs; a wave
 * it leaves unread loses the blob an earlier attempt stored.
 */
import { echoes } from "@bd/db";
import type { Blobs } from "@bd/ports";
import { and, asc, eq, lte } from "drizzle-orm";
import { userAgent } from "../sources/http.ts";
import { checkImage, imageAddress, refusesImages } from "../sources/image.ts";
import { fetchPage, type PageHead } from "../sources/page.ts";
import type { Step } from "./runner.ts";
import type { SelectOutput } from "./select.ts";
import { readSettings } from "./settings.ts";

export interface EnrichDeps {
  blobs: Blobs;
  fetch: typeof fetch;
  /** True when the run has no summarize model (empty chain or no prompts, #42): nothing would read the pages. */
  skip?: boolean;
}

/** What the step returns; the runner stores it in `run_steps.output`. Ids and counts only. */
export interface EnrichOutput {
  /** Waves with page text at `enrichKey(slot, topicId)`, in select's order. */
  read: { topicId: string; pages: number }[];
  /** Selected waves with no page text: every fetch failed, none was due, or the budget was spent. */
  unread: string[];
  /**
   * Of `unread`, the waves that got no fetch because the run's page budget
   * was spent before them (#663). Left out when none.
   */
  noBudget?: string[];
  /** Pages this run tried to fetch; at most `enrichPagesPerRun`. */
  fetched: number;
  /** Of those, the ones that gave no text. */
  failed: number;
  /** Set when the run has no summarize model (empty chain or no prompts): no page is fetched. */
  skipped?: true;
  /**
   * News images read from the pages' heads (ADR 0031), only while
   * `newsImages` is on: addresses kept, pages whose robots rules refuse
   * image previews (their echo's image is cleared), and addresses the
   * `HEAD` check turned down.
   */
  images?: { kept: number; refused: number; failedCheck: number };
}

/** One wave's page texts as stored in the blob. */
export interface Enriched {
  topicId: string;
  pages: { echoId: string; text: string }[];
}

export function enrichKey(slot: string, topicId: string): string {
  return `raw/${slot}/enrich/${topicId}.json`;
}

/** A wave's stored page texts by echo id; empty when it has none. */
export async function readEnriched(
  blobs: Blobs,
  slot: string,
  topicId: string,
): Promise<Map<string, string>> {
  const bytes = await blobs.get(enrichKey(slot, topicId));
  if (bytes === null) return new Map();
  const stored = JSON.parse(new TextDecoder().decode(bytes)) as Enriched;
  return new Map(stored.pages.map((p) => [p.echoId, p.text]));
}

/**
 * Which echoes' pages to fetch, at most `max`: the oldest echo of each fetch
 * group first, in the order given, then the others in the order given. Pure.
 */
export function pickPages(list: readonly { id: string; groupId: string }[], max: number): string[] {
  const seen = new Set<string>();
  const firsts: string[] = [];
  const rest: string[] = [];
  for (const e of list) {
    if (seen.has(e.groupId)) rest.push(e.id);
    else {
      seen.add(e.groupId);
      firsts.push(e.id);
    }
  }
  return [...firsts, ...rest].slice(0, Math.max(0, max));
}

export function enrichStep(deps: EnrichDeps): Step {
  return {
    name: "enrich",
    async run(ctx): Promise<EnrichOutput> {
      const { settings } = await readSettings(ctx.db, ctx.now());
      const output: EnrichOutput = { read: [], unread: [], fetched: 0, failed: 0 };
      if (deps.skip) return { ...output, skipped: true };
      const options = {
        timeoutMs: settings.fetchTimeoutSeconds * 1000,
        userAgent: userAgent(settings.canonicalOrigin),
        maxBytes: settings.enrichPageMaxKB * 1024,
        maxChars: settings.enrichPageMaxChars,
        fetch: deps.fetch,
      };
      // Read here rather than with summarize's `outputOf`, which imports this file.
      const select = ctx.outputs.get("select") as SelectOutput | null | undefined;
      let images: EnrichOutput["images"];
      let checks = settings.newsImageChecksPerRun;
      if (!select) throw new Error(`${ctx.slot}: no select output`);
      for (const { topicId } of select.selected) {
        // Ordered as summarize offers them, so every page is of an offered echo.
        const offered = await ctx.db
          .select({ id: echoes.id, groupId: echoes.groupId, url: echoes.url })
          .from(echoes)
          .where(and(eq(echoes.topicId, topicId), lte(echoes.firstSlot, ctx.slot)))
          .orderBy(asc(echoes.firstSeenAt), asc(echoes.id));
        const budget = Math.max(0, settings.enrichPagesPerRun - output.fetched);
        const picked = pickPages(offered, Math.min(settings.enrichPagesPerTopic, budget));
        const urls = new Map(offered.map((e) => [e.id, e.url]));
        const results = await Promise.all(
          picked.map(async (echoId) => ({
            echoId,
            result: await fetchPage(urls.get(echoId) ?? "", options),
          })),
        );
        output.fetched += picked.length;
        const pages: Enriched["pages"] = [];
        const groups = new Map(offered.map((e) => [e.id, e.groupId]));
        for (const { echoId, result } of results) {
          if (!result.ok) {
            output.failed++;
            continue;
          }
          pages.push({ echoId, text: result.text });
          const group = groups.get(echoId) ?? "";
          if (settings.newsImages && !settings.newsImagesOffGroups.includes(group)) {
            images ??= { kept: 0, refused: 0, failedCheck: 0 };
            await keepImage(ctx.db, echoId, result.head, images, (url) => {
              // Past the budget an address is kept unchecked (ADR 0031, section 3).
              if (checks <= 0) return Promise.resolve({ ok: true });
              checks--;
              return checkImage(url, {
                timeoutMs: options.timeoutMs,
                userAgent: options.userAgent,
                fetch: deps.fetch,
              });
            });
          }
        }
        const key = enrichKey(ctx.slot, topicId);
        if (pages.length === 0) {
          await deps.blobs.delete(key);
          output.unread.push(topicId);
          if (budget === 0 && settings.enrichPagesPerTopic > 0 && offered.length > 0)
            output.noBudget = [...(output.noBudget ?? []), topicId];
          continue;
        }
        const stored: Enriched = { topicId, pages };
        await deps.blobs.put(key, JSON.stringify(stored), "application/json");
        output.read.push({ topicId, pages: pages.length });
      }
      return images === undefined ? output : { ...output, images };
    },
  };
}

/**
 * What a page's head says about its echo's image (ADR 0031, sections 1 to 3):
 * robots rules refusing previews clear it, even a feed's; else a valid
 * `og:image` (or `twitter:image`) that passes `check` replaces it, with its
 * declared size. A page with neither leaves the feed's image as it is.
 */
async function keepImage(
  db: Parameters<Step["run"]>[0]["db"],
  echoId: string,
  head: PageHead,
  tally: NonNullable<EnrichOutput["images"]>,
  check: (url: string) => Promise<{ ok: boolean }>,
): Promise<void> {
  if (refusesImages(head.robots)) {
    tally.refused++;
    await db
      .update(echoes)
      .set({ imageUrl: null, imageWidth: null, imageHeight: null })
      .where(eq(echoes.id, echoId));
    return;
  }
  const url = imageAddress(head.image, head.url);
  if (url === null) return;
  if (!(await check(url)).ok) {
    tally.failedCheck++;
    return;
  }
  tally.kept++;
  await db
    .update(echoes)
    .set({ imageUrl: url, imageWidth: head.width, imageHeight: head.height })
    .where(eq(echoes.id, echoId));
}
