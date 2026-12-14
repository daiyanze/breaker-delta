/**
 * The review step (M4-06, #79): a step of the run on the step runner (ADR
 * 0018), after commit. It takes due predictions, fetches outside evidence,
 * and has the model propose a verdict that cites evidence by id. Code
 * decides what may be evidence and what is stored (invariant 1,
 * `packages/core/src/review.ts`).
 *
 * 1. **Due.** Predictions whose `due_at` has passed and that have no verdict
 *    yet, at most `reviewsPerRun`: those never tried first, then the least
 *    recently tried (`review_attempts`), then oldest due. One left out waits
 *    for a later run.
 * 2. **Evidence.** Each verification adapter (`VERIFICATION_ADAPTERS`:
 *    news search, then Wikipedia pageviews) is asked about the topic's name
 *    over the review window (registration to due date). Each URL is one
 *    `fetchSource` call with the scan's timeout and retries; a URL that fails
 *    or a body that cannot be read gives no evidence and does not fail the
 *    step. When every URL fails, that is an outage, not too little evidence:
 *    the prediction stays due. News: one item per result. Pageviews: one
 *    item per article, its views summed over the window; an article with no
 *    views is no evidence. At most `reviewEvidencePerSource` items per
 *    source are kept, counted after step 3.
 * 3. **Never the system's own echoes.** An item whose normalised URL is the
 *    URL of an echo the system stored, or whose title (as listed, or without
 *    the outlet's " - Outlet" suffix) is the title of an echo at that URL or
 *    of the topic's own echoes, is left out (`withoutOwnEchoes`) before
 *    anything is stored or shown to the model. Google News links an article
 *    under its own URL, so the title is what finds it.
 * 4. **Verdict.** With at least `reviewMinEvidence` items the model is asked
 *    (`VerdictDriver`, a tool-less call; titles go in as data, invariant 6)
 *    and may cite only the ids it was offered. With fewer, or when it cites
 *    fewer, the verdict is `undetermined` with code's own reason
 *    (`decideVerdict`, `tooLittleEvidenceReason`); with fewer offered the
 *    model is not asked at all.
 * 5. **Store.** The evidence offered and the verdict (`proposed`, in the
 *    criterion's language) are one batch. Only added: a prediction with a
 *    verdict is not due again, and a revision is the desk's (ADR 0013).
 * 6. **Failures.** A prediction whose model call fails, or whose answer's
 *    reason names an address or holds markup (`nameCitesNoAddress`,
 *    `writesNoMarkup`, as summaries are checked; invariant 2), gets no
 *    verdict and no evidence row; its attempt is counted and it is due
 *    again in a later run. The error and the answer are not kept.
 *
 * With no review model (an empty `reviewProviders` chain, or no verdict
 * prompt) the step fetches nothing, writes nothing and marks its output
 * `skipped`. The review's model calls are not recorded in `model_calls` yet
 * (`docs/schema.md`, "Not in this schema").
 *
 * The output holds prediction ids, outcomes and counts, never URLs or text.
 */
import { ModelLanguageSchema } from "@bd/contracts";
import {
  decideVerdict,
  enoughEvidence,
  normaliseUrl,
  type ReviewOutcome,
  tooLittleEvidenceReason,
  withoutOwnEchoes,
} from "@bd/core";
import { echoes, evidence, predictions, reviewAttempts, topics, verdicts } from "@bd/db";
import type { VerdictDriver, VerdictEvidence } from "@bd/judge";
import { and, asc, eq, lte, notExists, or, sql } from "drizzle-orm";
import { fetchSource, userAgent } from "../sources/http.ts";
import { VERIFICATION_ADAPTERS } from "../sources/verification/index.ts";
import type { NewsEvidence } from "../sources/verification/news-search.ts";
import type { PageviewsEvidence } from "../sources/verification/wikipedia-pageviews.ts";
import type { Evidence, VerificationAdapter } from "../sources/verification.ts";
import { nameCitesNoAddress, writesNoMarkup } from "./assign.ts";
import { sha256 } from "./commit.ts";
import type { Step } from "./runner.ts";
import { readSettings } from "./settings.ts";

export interface ReviewDeps {
  /** Null: no review model this run (empty chain or no prompt); the step is skipped. */
  driver: VerdictDriver | null;
  fetch: typeof fetch;
  /** The verification adapters; `VERIFICATION_ADAPTERS` unless a test gives others. */
  adapters?: Readonly<Record<string, VerificationAdapter>>;
}

/** What the step returns; the runner stores it in `run_steps.output`. Ids and counts only. */
export interface ReviewOutput {
  /** Predictions that got a verdict this run, in due order. */
  reviewed: { predictionId: string; outcome: ReviewOutcome; evidence: number; cited: number }[];
  /** Predictions whose model call failed: due again next run. */
  failed: string[];
  /** URLs fetched, and of those the ones that gave no evidence (failed or unreadable). */
  fetched: number;
  unread: number;
  /** Set when the run has no review model: nothing fetched or written. */
  skipped?: true;
}

/** One evidence item before it is stored. */
interface Candidate {
  sourceId: string;
  kind: VerdictEvidence["kind"];
  url: string;
  title: string;
  /** Every form of the title, compared with the echoes' titles (`withoutOwnEchoes`). */
  titles: string[];
  publisher: string;
  publishedAt: number | null;
  /** Numbers written by code. */
  detail: Record<string, number> | null;
}

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** One adapter's parsed evidence as candidates, before the echoes are left out. */
function candidatesOf(sourceId: string, found: readonly Evidence[]): Candidate[] {
  const news = found.filter((e): e is NewsEvidence => e.kind === "news");
  const views = found.filter((e): e is PageviewsEvidence => e.kind === "pageviews");
  const out: Candidate[] = news.map((n) => ({
    sourceId,
    kind: "news",
    url: n.url,
    title: n.title,
    titles: [n.title, n.listedTitle],
    publisher: n.publisher,
    publishedAt: n.publishedAt,
    detail: null,
  }));
  const byArticle = new Map<string, { url: string; views: number; days: Set<number> }>();
  for (const v of views) {
    const a = byArticle.get(v.article) ?? { url: v.url, views: 0, days: new Set<number>() };
    if (!a.days.has(v.day)) {
      a.days.add(v.day);
      a.views += v.views;
    }
    byArticle.set(v.article, a);
  }
  for (const [article, a] of byArticle) {
    if (a.views <= 0) continue;
    const title = article.replaceAll("_", " ");
    out.push({
      sourceId,
      kind: "pageviews",
      url: a.url,
      title,
      titles: [title],
      publisher: "Wikipedia",
      publishedAt: null,
      detail: { views: a.views, days: a.days.size },
    });
  }
  return out;
}

function noteOf(c: Candidate): string | null {
  if (c.kind !== "pageviews" || c.detail === null) return null;
  return `${c.detail.views} views by people over ${c.detail.days} day(s) between registration and due date.`;
}

export function reviewStep(deps: ReviewDeps): Step {
  const adapters = Object.values(deps.adapters ?? VERIFICATION_ADAPTERS);
  return {
    name: "review",
    async run(ctx): Promise<ReviewOutput> {
      const nowMs = ctx.now();
      const { settings } = await readSettings(ctx.db, nowMs);
      const output: ReviewOutput = { reviewed: [], failed: [], fetched: 0, unread: 0 };
      const driver = deps.driver;
      if (driver === null) return { ...output, skipped: true };
      const min = settings.reviewMinEvidence;
      const fetchOptions = {
        timeoutMs: settings.fetchTimeoutSeconds * 1000,
        userAgent: userAgent(settings.canonicalOrigin),
        retries: settings.fetchRetries,
        retryDelayMs: settings.fetchRetryDelaySeconds * 1000,
        fetch: deps.fetch,
      };

      const due = await ctx.db
        .select({
          id: predictions.id,
          topicId: predictions.topicId,
          criterion: predictions.criterion,
          lang: predictions.lang,
          registeredAt: predictions.registeredAt,
          dueAt: predictions.dueAt,
          name: topics.name,
        })
        .from(predictions)
        .innerJoin(topics, eq(topics.id, predictions.topicId))
        .leftJoin(reviewAttempts, eq(reviewAttempts.predictionId, predictions.id))
        .where(
          and(
            lte(predictions.dueAt, nowMs),
            notExists(
              ctx.db
                .select({ one: sql`1` })
                .from(verdicts)
                .where(eq(verdicts.predictionId, predictions.id)),
            ),
          ),
        )
        // Not tried yet first, then the least recently tried, so predictions
        // that keep failing do not hold the others back.
        .orderBy(
          sql`${reviewAttempts.lastAttemptAt} IS NOT NULL`,
          asc(reviewAttempts.lastAttemptAt),
          asc(predictions.dueAt),
          asc(predictions.id),
        )
        .limit(settings.reviewsPerRun);

      /** Leaves the prediction due, tried at this time. */
      const attempted = (predictionId: string) =>
        ctx.db
          .insert(reviewAttempts)
          .values({ predictionId, attempts: 1, lastAttemptAt: nowMs })
          .onConflictDoUpdate({
            target: reviewAttempts.predictionId,
            set: { attempts: sql`${reviewAttempts.attempts} + 1`, lastAttemptAt: nowMs },
          });

      for (const p of due) {
        const query = { subject: p.name, from: p.registeredAt, to: p.dueAt };
        const found: Candidate[] = [];
        let asked = 0;
        let read = 0;
        for (const adapter of adapters) {
          const items: Evidence[] = [];
          for (const url of adapter.urls(query)) {
            asked++;
            output.fetched++;
            const res = await fetchSource(url, fetchOptions);
            if (!res.ok) {
              output.unread++;
              continue;
            }
            try {
              items.push(...adapter.parse(res.body, url));
              read++;
            } catch {
              // An unreadable body is no evidence; its text is not kept.
              output.unread++;
            }
          }
          found.push(...candidatesOf(adapter.sourceId, items));
        }
        // Every source down is an outage, not too little evidence: try again later.
        if (asked > 0 && read === 0) {
          await attempted(p.id);
          output.failed.push(p.id);
          continue;
        }

        // The system's own echoes: those at these URLs, and every echo of the topic.
        const urls = [...new Set(found.map((c) => normaliseUrl(c.url)).filter((u) => u !== null))];
        const own = await ctx.db
          .select({ url: echoes.url, title: echoes.title })
          .from(echoes)
          .where(
            or(
              eq(echoes.topicId, p.topicId),
              sql`${echoes.url} IN (SELECT value FROM json_each(${JSON.stringify(urls)}))`,
            ),
          );
        const perSource = new Map<string, number>();
        const kept = withoutOwnEchoes(found, own).filter((c) => {
          const n = (perSource.get(c.sourceId) ?? 0) + 1;
          perSource.set(c.sourceId, n);
          return n <= settings.reviewEvidencePerSource;
        });
        const admitted = await Promise.all(
          kept.map(async (c) => ({
            ...c,
            id: `ev${(await sha256(`${p.id}\n${c.url}`)).slice(0, 24)}`,
          })),
        );

        const lang = ModelLanguageSchema.safeParse(p.lang).data ?? "en";
        let answer: Awaited<ReturnType<VerdictDriver["verdict"]>> | null = null;
        if (enoughEvidence(admitted.length, min)) {
          try {
            answer = await driver.verdict({
              criterion: p.criterion,
              lang,
              from: isoDay(p.registeredAt),
              to: isoDay(p.dueAt),
              evidence: admitted.map((c) => ({
                id: c.id,
                kind: c.kind,
                title: c.title,
                publisher: c.publisher,
                publishedAt: c.publishedAt === null ? null : isoDay(c.publishedAt),
                note: noteOf(c),
              })),
            });
          } catch {
            // The error may quote the model's answer: keep nothing of it.
            answer = null;
          }
          // Invariant 2, as for summaries (`validate.ts`): the reason may name
          // no address the criterion and the evidence titles lack, and holds no
          // markup. An answer that fails is not kept, like a failed call.
          const reference = [p.criterion, ...admitted.map((c) => c.title)].join("\n");
          if (
            answer === null ||
            !nameCitesNoAddress(answer.value.reason, reference) ||
            !writesNoMarkup(answer.value.reason)
          ) {
            await attempted(p.id);
            output.failed.push(p.id);
            continue;
          }
        }
        const decided = decideVerdict(
          admitted.map((c) => c.id),
          answer?.value ?? null,
          min,
        );
        const counted = answer === null ? admitted.length : decided.evidenceIds.length;
        const reason = decided.tooLittle
          ? tooLittleEvidenceReason(lang, counted, min)
          : (answer?.value.reason ?? "");

        const writes: Parameters<typeof ctx.db.batch>[0][number][] = admitted.map((c) =>
          ctx.db
            .insert(evidence)
            .values({
              id: c.id,
              predictionId: p.id,
              sourceId: c.sourceId,
              kind: c.kind,
              url: c.url,
              title: c.title,
              publisher: c.publisher,
              publishedAt: c.publishedAt,
              detail: c.detail === null ? null : JSON.stringify(c.detail),
              fetchedAt: nowMs,
            })
            .onConflictDoNothing({ target: evidence.id }),
        );
        writes.push(
          ctx.db
            .insert(verdicts)
            .values({
              id: `v${(await sha256(p.id)).slice(0, 24)}`,
              predictionId: p.id,
              outcome: decided.outcome,
              status: "proposed",
              lang,
              reason,
              evidenceIds: JSON.stringify(decided.evidenceIds),
              writer: answer?.provider ?? null,
              decidedAt: nowMs,
            })
            .onConflictDoNothing({ target: verdicts.id }),
        );
        const [head, ...rest] = writes;
        if (head) await ctx.db.batch([head, ...rest]);
        output.reviewed.push({
          predictionId: p.id,
          outcome: decided.outcome,
          evidence: admitted.length,
          cited: decided.evidenceIds.length,
        });
      }
      return output;
    },
  };
}
