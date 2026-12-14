/**
 * The pre-1.0 import (ADR 0029): the old program's topics become frozen v1
 * topics, each old appearance a published summary, each old link that still
 * answers an echo.
 *
 * **Started by a file.** `scripts/legacy-export.ts` writes the export; the
 * owner puts it in the blob store at `LEGACY_KEY`. While it is there, each
 * run's last step imports the next `LEGACY_BATCH` appearances not yet
 * imported, oldest topic first, until none is left. With no file the step
 * reads one key and writes nothing.
 *
 * **Safe to run again, and never fails the run.** Ids come from the
 * export: a topic's from its old key, a summary's from the key, its edition
 * and its place among that topic's appearances in the edition (the old site
 * could show one topic twice in an edition). An appearance whose summary
 * exists is skipped, so the same export adds only what is new. A file that
 * does not parse, an old slug another imported topic already holds, and an
 * appearance whose writes fail are counted in the output and left alone:
 * the step is the run's last, and a run that fails holds the board back
 * (it shows the latest done run). Export once, after the old program has
 * stopped: a newer export can group old items differently, and an item
 * under a new key is a new topic (one that reuses an imported old slug is
 * skipped).
 *
 * **Invariant 2 for the old text.** The old model wrote the titles and
 * bodies, so they pass the checks every v1 summary passes: no markup
 * (`writesNoMarkup`) and no address the cited echoes' titles lack
 * (`nameCitesNoAddress`). A text that fails is left out; an appearance with
 * no text left is stored as a discarded summary (never shown, so not tried
 * again) and its links are not stored.
 *
 * **Rows** (decisions 1 to 5):
 *
 * - `topics`: `imported_from = 'pre-1.0'`, `state = 'flat'`, created and
 *   formed at its first appearance, gone flat `calmAfterDays` after its last
 *   (moved on by a later appearance). Its slug is made as assign makes one
 *   (`freeSlug`) from the English title of its first appearance, and the
 *   old slug is kept in `legacy_slug`, whose address answers 301 to it.
 *   No wave point, no event, no prediction: it is on no board and in no
 *   change feed, mail or record.
 * - `summaries`: version 1, 2, … in the order the topic appeared,
 *   `writer = 'pre-1.0'`, `unverified`, no model, no source text read, at
 *   the old edition's slot. `summary_texts` in each language the old item
 *   had that passed the checks. `summary_evidence`: the echoes of its links.
 * - `echoes`: each link is normalised (`normaliseUrl`); a URL that is
 *   already an echo is cited as it is, with its own group and topic; any
 *   other is fetched once (`fetchPageTitle`) and, when it answers with a
 *   title, stored in the `pre-1.0` group with that title, first seen at the
 *   old edition, in the imported topic. A link that does not answer is
 *   counted and dropped: no model-chosen URL is stored unfetched, and no old
 *   source name is stored at all (invariant 2).
 *
 * The fetched titles are data (invariant 6): they go into `echoes.title`
 * only. The output holds counts, never URLs or titles.
 *
 * Invariant 1 and 9 exceptions (ADR 0029, "Exceptions"): the state and dates
 * above are set here, not by `@bd/core`, and the batch size and the slot
 * times are constants of this one-off job.
 */
import { normaliseUrl } from "@bd/core";
import type { Blobs } from "@bd/ports";
import { sql } from "drizzle-orm";
import { fetchPageTitle, type PageResult } from "../sources/page.ts";
import { freeSlug, nameCitesNoAddress, writesNoMarkup } from "./assign.ts";
import { echoId, MAX_TITLE } from "./ingest.ts";
import type { Step } from "./runner.ts";
import { readSettings } from "./settings.ts";
import { withTraditional } from "./traditional.ts";

/** The value of `topics.imported_from` and of `summaries.writer`. */
export const LEGACY_SOURCE = "pre-1.0";
/** The source group every fetched pre-1.0 link belongs to. */
export const LEGACY_GROUP = "pre-1.0";
/** Where the owner puts the export in the blob store. */
export const LEGACY_KEY = "legacy/pre-1.0.json";
/** Appearances imported per run: about two links each, so about 50 fetches. */
export const LEGACY_BATCH = 25;
/**
 * No appearance is started once this much of the run's time has gone on
 * the import: the step runs after the whole pipeline, in the same call.
 */
export const LEGACY_BUDGET_MS = 300_000;

const DAY = 86_400_000;

export interface LegacyText {
  lang: "zh" | "en" | "ja";
  title: string;
  body: string;
}

export interface LegacyAppearance {
  /** The old edition's id, as in its old address: `2026-12-10-morning`. */
  edition: string;
  texts: LegacyText[];
  links: string[];
}

export interface LegacyExport {
  source: typeof LEGACY_SOURCE;
  editions: { id: string; slot: string; at: number }[];
  /** `key` is the old topic key (`arc:…`, `led:…`, `own:…`), `slug` the old slug. */
  topics: { key: string; slug: string; appearances: LegacyAppearance[] }[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isStr = (v: unknown, min = 1): v is string => typeof v === "string" && v.length >= min;

/**
 * The export, checked field by field (the pipeline core has no schema
 * library; `@bd/contracts` is for the read and model contracts). Throws on
 * the first field that does not fit, naming it.
 */
export function parseLegacyExport(value: unknown): LegacyExport {
  const fail = (where: string): never => {
    throw new Error(`legacy export: bad ${where}`);
  };
  if (!isObj(value) || value.source !== LEGACY_SOURCE) fail("source");
  const v = value as Record<string, unknown>;
  if (!Array.isArray(v.editions) || !Array.isArray(v.topics)) fail("shape");
  const editions = (v.editions as unknown[]).map((e, i) => {
    if (
      !isObj(e) ||
      !isStr(e.id) ||
      !/^\d{4}-\d{2}-\d{2}-\w+$/.test(e.id) ||
      !isStr(e.slot) ||
      !/^\d{8}T\d{4}$/.test(e.slot) ||
      !Number.isInteger(e.at)
    ) {
      return fail(`edition ${i}`);
    }
    return { id: e.id, slot: e.slot, at: e.at as number };
  });
  const known = new Set(editions.map((e) => e.id));
  const topics = (v.topics as unknown[]).map((t, i) => {
    if (!isObj(t) || !isStr(t.key) || !isStr(t.slug) || !Array.isArray(t.appearances)) {
      return fail(`topic ${i}`);
    }
    if (t.appearances.length === 0) fail(`topic ${i} appearances`);
    const appearances = (t.appearances as unknown[]).map((a, j) => {
      const where = `topic ${i} appearance ${j}`;
      if (!isObj(a) || !isStr(a.edition) || !known.has(a.edition)) return fail(where);
      if (!Array.isArray(a.texts) || a.texts.length === 0 || !Array.isArray(a.links)) {
        return fail(where);
      }
      const langs = new Set<string>();
      const texts = (a.texts as unknown[]).map((x) => {
        if (
          !isObj(x) ||
          !(x.lang === "zh" || x.lang === "en" || x.lang === "ja") ||
          !isStr(x.title) ||
          x.title.trim() === "" ||
          !isStr(x.body, 0)
        ) {
          return fail(`${where} text`);
        }
        if (langs.has(x.lang)) fail(`${where} language ${x.lang} twice`);
        langs.add(x.lang);
        return { lang: x.lang, title: x.title, body: x.body } as LegacyText;
      });
      const links = (a.links as unknown[]).filter((l): l is string => isStr(l));
      return { edition: a.edition, texts, links };
    });
    return { key: t.key, slug: t.slug, appearances };
  });
  return { source: LEGACY_SOURCE, editions, topics };
}

export interface LegacyImportOutput {
  /** False when there is no export in the blob store. */
  pending: boolean;
  /** Appearances imported this run. */
  imported: number;
  /** Appearances still to import after this run. */
  remaining: number;
  topics: number;
  echoes: number;
  /** Links already stored as echoes, cited as they are. */
  known: number;
  /** Links that were refused, did not answer or had no title. */
  dropped: number;
  /** Texts left out by the invariant 2 checks. */
  refusedTexts: number;
  /** Appearances with no text left, stored as discarded summaries. */
  discarded: number;
  /** Topics left out because another imported topic holds their old slug. */
  slugTaken: number;
  /** Appearances whose writes failed this run; tried again next run. */
  failed: number;
  /** True when the file did not parse: nothing was imported. */
  invalid: boolean;
}

async function hash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 24);
}

export const legacyTopicId = async (key: string) => `tpre${await hash(`topic|${key}`)}`;
/** `n`: the appearance's place among the topic's appearances in that edition, from 0. */
export const legacySummaryId = async (key: string, edition: string, n: number) =>
  `spre${await hash(`summary|${key}|${edition}|${n}`)}`;

/** Whether an old text keeps to invariant 2, as a v1 summary must (`validate.ts`). */
function textPasses(t: LegacyText, reference: string): boolean {
  return [t.title, t.body].every(
    (x) => x === "" || (writesNoMarkup(x) && nameCitesNoAddress(x, reference)),
  );
}

export interface LegacyImportDeps {
  blobs: Blobs;
  fetch: typeof fetch;
  /** Left out, `fetchPageTitle`; tests pass their own. */
  fetchTitle?: (url: string) => Promise<PageResult>;
}

export function legacyImportStep(deps: LegacyImportDeps): Step {
  return {
    name: "legacy-import",
    async run(ctx): Promise<LegacyImportOutput> {
      const none = {
        imported: 0,
        remaining: 0,
        topics: 0,
        echoes: 0,
        known: 0,
        dropped: 0,
        refusedTexts: 0,
        discarded: 0,
        slugTaken: 0,
        failed: 0,
        invalid: false,
      };
      const started = ctx.now();
      const raw = await deps.blobs.get(LEGACY_KEY);
      if (raw === null) return { pending: false, ...none };
      let data: LegacyExport;
      try {
        data = parseLegacyExport(JSON.parse(new TextDecoder().decode(raw)));
      } catch (error) {
        // The field it names, never the file's text.
        const own = error instanceof Error && error.message.startsWith("legacy export:");
        console.error("legacy-import:", own ? error.message : "the file is not JSON");
        return { pending: true, ...none, invalid: true };
      }
      const editions = new Map(data.editions.map((e) => [e.id, e]));
      const { settings } = await readSettings(ctx.db, ctx.now());
      const fetchTitle =
        deps.fetchTitle ??
        ((url: string) =>
          fetchPageTitle(url, {
            timeoutMs: settings.fetchTimeoutSeconds * 1000,
            maxBytes: settings.enrichPageMaxKB * 1024,
            maxChars: MAX_TITLE,
            fetch: deps.fetch,
          }));

      const done = new Set(
        (
          await ctx.db.values<[string]>(
            sql`SELECT id FROM summaries WHERE writer = ${LEGACY_SOURCE}`,
          )
        ).map(([id]) => id),
      );
      const holders = new Map(
        await ctx.db.values<[string, string]>(
          sql`SELECT legacy_slug, id FROM topics WHERE legacy_slug IS NOT NULL`,
        ),
      );
      const out = { ...none };
      const work: {
        topic: LegacyExport["topics"][number];
        index: number;
        summaryId: string;
      }[] = [];
      for (const topic of data.topics) {
        const holder = holders.get(topic.slug);
        if (holder !== undefined && holder !== (await legacyTopicId(topic.key))) {
          out.slugTaken += 1;
          continue;
        }
        const seen = new Map<string, number>();
        for (const [index, a] of topic.appearances.entries()) {
          const n = seen.get(a.edition) ?? 0;
          seen.set(a.edition, n + 1);
          const summaryId = await legacySummaryId(topic.key, a.edition, n);
          if (!done.has(summaryId)) work.push({ topic, index, summaryId });
        }
      }
      if (work.length === 0) return { pending: true, ...out };

      await ctx.db.run(sql`INSERT INTO source_groups (id, name, layer, enabled)
        VALUES (${LEGACY_GROUP}, 'Breaker Delta before 1.0', 1, 0) ON CONFLICT (id) DO NOTHING`);

      let attempted = 0;
      for (const { topic, index, summaryId } of work.slice(0, LEGACY_BATCH)) {
        if (ctx.now() - started > LEGACY_BUDGET_MS) break;
        attempted += 1;
        try {
          const result = await importAppearance(topic, index, summaryId);
          if (result === "discarded") out.discarded += 1;
          else out.imported += 1;
        } catch (error) {
          out.failed += 1;
          const kind = error instanceof Error ? error.name : "error";
          console.error("legacy-import: an appearance did not import", kind);
        }
      }
      return { pending: true, ...out, remaining: work.length - (attempted - out.failed) };

      async function importAppearance(
        topic: LegacyExport["topics"][number],
        index: number,
        summaryId: string,
      ): Promise<"imported" | "discarded"> {
        const a = topic.appearances[index];
        const edition = editions.get(a?.edition ?? "");
        if (!a || !edition) throw new Error("appearance without its edition");
        const topicId = await legacyTopicId(topic.key);
        const first = editions.get(topic.appearances[0]?.edition ?? "") ?? edition;
        const lastAt = edition.at;
        const writes: Parameters<typeof ctx.db.batch>[0][number][] = [];

        // The links first, side by side: the text checks read the cited echoes' titles.
        const cited = new Map<string, string>();
        const fresh: { id: string; url: string; title: string }[] = [];
        const urls = [
          ...new Set(
            a.links.flatMap((link) => {
              const url = normaliseUrl(link);
              if (url === null) out.dropped += 1;
              return url === null ? [] : [url];
            }),
          ),
        ];
        const looked = await Promise.all(
          urls.map(async (url) => {
            const id = await echoId(url);
            const known = await ctx.db.values<[string]>(
              sql`SELECT title FROM echoes WHERE url = ${url}`,
            );
            if (known[0] !== undefined) return { id, url, known: known[0][0] };
            return { id, url, got: await fetchTitle(url) };
          }),
        );
        for (const l of looked) {
          if ("known" in l) {
            out.known += 1;
            cited.set(l.id, l.known);
          } else if (l.got.ok) {
            fresh.push({ id: l.id, url: l.url, title: l.got.text });
            cited.set(l.id, l.got.text);
          } else {
            out.dropped += 1;
          }
        }
        const reference = [...cited.values()].join("\n");
        const texts = a.texts.filter((t) => textPasses(t, reference));
        out.refusedTexts += a.texts.length - texts.length;

        if (texts.length === 0) {
          await ctx.db.run(sql`INSERT INTO summaries
            (id, topic_id, version, status, reason, writer, unverified, source_text_read,
              risk_flags, slot, created_at)
            VALUES (${summaryId}, ${topicId}, NULL, 'discarded', 'formed', ${LEGACY_SOURCE},
              1, 0, '[]', ${edition.slot}, ${edition.at})`);
          return "discarded";
        }

        const existing = await ctx.db.values<[number | null]>(
          sql`SELECT max(version) FROM summaries WHERE topic_id = ${topicId}`,
        );
        const topicExists =
          (await ctx.db.values(sql`SELECT 1 FROM topics WHERE id = ${topicId}`)).length > 0;
        const wentFlat = lastAt + settings.calmAfterDays * DAY;
        if (!topicExists) {
          // The name is stored too, so it passes the same checks: the first
          // English title that does, else the first title that does.
          const passing = topic.appearances.flatMap((x) =>
            x.texts.filter((t) => writesNoMarkup(t.title) && nameCitesNoAddress(t.title, "")),
          );
          const name =
            passing.find((t) => t.lang === "en")?.title ??
            texts.find((t) => t.lang === "en")?.title ??
            passing[0]?.title ??
            texts[0]?.title ??
            topicId;
          const slug = await freeSlug(ctx.db, name, topicId, new Set());
          writes.push(
            ctx.db.run(sql`INSERT INTO topics
              (id, slug, name, state, created_at, formed_at, went_flat_at, imported_from,
                legacy_slug)
              VALUES (${topicId}, ${slug}, ${name}, 'flat', ${first.at}, ${first.at},
                ${wentFlat}, ${LEGACY_SOURCE}, ${topic.slug})`),
          );
          out.topics += 1;
        } else {
          writes.push(
            ctx.db.run(sql`UPDATE topics SET went_flat_at = max(went_flat_at, ${wentFlat})
              WHERE id = ${topicId} AND imported_from = ${LEGACY_SOURCE}`),
          );
        }
        for (const e of fresh) {
          writes.push(
            ctx.db.run(sql`INSERT INTO echoes
              (id, url, group_id, title, lang, first_seen_at, first_slot, topic_id)
              VALUES (${e.id}, ${e.url}, ${LEGACY_GROUP}, ${e.title}, 'und', ${edition.at},
                ${edition.slot}, ${topicId})
              ON CONFLICT (url) DO NOTHING`),
          );
        }
        out.echoes += fresh.length;

        const version = (existing[0]?.[0] ?? 0) + 1;
        writes.push(
          ctx.db.run(sql`INSERT INTO summaries
            (id, topic_id, version, status, reason, writer, unverified, source_text_read,
              risk_flags, slot, created_at)
            VALUES (${summaryId}, ${topicId}, ${version}, 'published',
              ${version === 1 ? "formed" : "new_echoes"}, ${LEGACY_SOURCE}, 1, 0, '[]',
              ${edition.slot}, ${edition.at})`),
          // The Traditional text with the Simplified one (ADR 0032).
          ...withTraditional(texts).map((t) =>
            ctx.db.run(sql`INSERT INTO summary_texts (summary_id, lang, title, body)
              VALUES (${summaryId}, ${t.lang}, ${t.title}, ${t.body})`),
          ),
          ...[...cited.keys()].map((echo) =>
            ctx.db.run(sql`INSERT INTO summary_evidence (summary_id, echo_id)
              VALUES (${summaryId}, ${echo})`),
          ),
        );
        // One transaction per appearance: a failure leaves it to the next run whole.
        const [head, ...rest] = writes;
        if (head) await ctx.db.batch([head, ...rest]);
        return "imported";
      }
    },
  };
}
