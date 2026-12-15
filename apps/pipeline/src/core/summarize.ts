/**
 * The summarize step (M1-18, #34): one tool-less model call per wave the
 * select step chose. The model proposes; validate and commit decide what is
 * stored (invariant 1, ADR 0003).
 *
 * 1. **Waves.** The `selected` list of this slot's select output, in order.
 * 2. **Input.** The topic's name and its echoes first seen in this slot or
 *    earlier (id, title, excerpt), oldest first; the languages from
 *    settings; `first` when the reason is `formed`, so the model proposes
 *    the review criterion. An echo whose page the enrich step read (#45)
 *    has that text in its own `page` field, apart from its excerpt, so the
 *    prompt (`summarize-prompt.ts` in `@bd/judge`) passes it as data. The
 *    draft records whether any did (`sourceTextRead`); a wave enrich left
 *    unread, or a run with no enrich output (one started before the step
 *    existed), is written from titles and excerpts only.
 * 2a. **First summary waits for a page** (#663). A wave due as `formed`
 *    that enrich could not fetch for because the run's page budget was
 *    spent (`noBudget`) gets no call while it formed less than
 *    `firstSummaryWaitHours` before this slot's start: it stays due
 *    (`awaitingPages`) and select takes it again next run, when it comes
 *    first (`selectForSummary`) and so gets pages first. After that it is
 *    written as above. A wave whose fetches were tried and failed does not
 *    wait: trying the same pages again would spend the budget for little.
 *    Rewrites never wait, nor does a run with no enrich output.
 * 3. **Draft.** The model's answer, with what the step asked for (the echo
 *    ids it offered, the languages, `first`) and who answered, goes to the
 *    blob `draftKey(slot, topicId)`. The model's text is data, kept out of
 *    `run_steps` (invariant 6), so the steps pass topic ids only. Drafts sit
 *    under `raw/<slot>/`, so retention removes them with the scan's raw
 *    responses (`rawRetentionDays`).
 * 4. **Failures.** A wave whose model call fails gets no draft and no
 *    summary row; it is due again next run. The error is not kept, since it
 *    may quote the model's answer.
 * 5. **Usage.** Every HTTP call the driver made for a wave, answered or
 *    not, is a `model_calls` row (`usage.ts`, #48).
 *
 * With no summarize model (an empty `summarizeProviders` chain, #42) and no
 * job queue the step makes no call, writes no draft and marks its output
 * `skipped`; the selected waves stay due for a later run.
 *
 * **The job queue** (ADR 0025, #457). With `queue://local` first in the
 * chain, the step looks at each wave's job before it calls the chain
 * (`queue.ts`):
 *
 * - no job: with the queue on (a valid runner poll within
 *   `queueFallbackMinutes`), it makes one and the wave stays due (`queued`);
 *   with it off, it calls the chain;
 * - pending and younger than `queueFallbackMinutes`, with the queue on: the
 *   wave stays due, no call;
 * - pending and older, or with the queue off, or failed: the job is expired
 *   and the chain is called;
 * - answered: the answer is checked (`checkAnswer`) and, if it passes, it is
 *   the draft, written by the queue entry's `name`; if not, the job is
 *   rejected and the chain is called;
 * - for another reason than the wave's now, or (pending) for another prompt
 *   version than the current one: expired at once, as if there were none.
 *
 * Every job that ends writes one `model_calls` row under the entry's name
 * (ADR 0025, decision 6). An answer may cite only echoes the job offered
 * that are still the wave's (invariant 2). A wave that needs the chain when
 * there is none stays due (`noChain`); with no chain and the queue off, a
 * step that drafted nothing is `skipped`, as with no model (decision 1). A
 * retried attempt of a slot that used a job's answer reads it again.
 *
 * A retried or resumed attempt asks again and replaces the drafts.
 */
import type { Language, ModelLanguage } from "@bd/contracts";
import { type SummaryReason, slotStart } from "@bd/core";
import { type Db, echoes, topics } from "@bd/db";
import { callsOf, type DriverEcho, type ModelDriver } from "@bd/judge";
import type { Blobs } from "@bd/ports";
import { and, asc, eq, lte } from "drizzle-orm";
import { type EnrichOutput, readEnriched } from "./enrich.ts";
import type { SummarizeQueue } from "./model.ts";
import {
  checkAnswer,
  createJob,
  type JobRequest,
  jobCall,
  type ModelJob,
  moveJob,
  openJob,
  queueOn,
  readAnswer,
  readRequest,
  reportedModel,
  usedInSlot,
} from "./queue.ts";
import type { Step, StepContext } from "./runner.ts";
import type { SelectOutput } from "./select.ts";
import { readSettings } from "./settings.ts";
import { recordCalls } from "./usage.ts";

export interface SummarizeDeps {
  /**
   * The chain (without the queue entry). Null: no chain this run (an empty
   * chain, #42); with no queue either, the step is skipped.
   */
  driver: ModelDriver | null;
  blobs: Blobs;
  /** The job queue (ADR 0025). Null or left out: none. */
  queue?: SummarizeQueue | null;
}

/** What the step returns; the runner stores it in `run_steps.output`. Ids only. */
export interface SummarizeOutput {
  /** Waves with a draft at `draftKey(slot, topicId)`, in select's order. */
  drafted: { topicId: string; reason: SummaryReason }[];
  /** Waves whose model call failed, or that have no echo to cite. */
  failed: string[];
  /** Set when there was no summarize model: no call was made, no draft written. */
  skipped?: true;
  /** Waves left due while their job waits for the owner's machine (ADR 0025). */
  queued?: string[];
  /** Waves left due because they needed the chain and there was none this run. */
  noChain?: string[];
  /** First summaries left due because enrich read none of their pages yet (#663). */
  awaitingPages?: string[];
}

/** One draft as stored in the blob. Written by code except `answer`. */
export interface Draft {
  topicId: string;
  reason: SummaryReason;
  /** True when the model was asked for the review criterion. */
  first: boolean;
  /** The echo ids the model was given; the only ones it may cite. */
  offered: string[];
  /** The languages it was asked to write, in order. */
  languages: string[];
  /** True when at least one offered echo came with its page's text (enrich, #45). */
  sourceTextRead: boolean;
  /** Who answered (ADR 0005). */
  provider: string;
  model: string;
  /**
   * The version of the prompt it was sent (#48); null while unversioned.
   * Absent in drafts written before #48.
   */
  promptVersion?: string | null;
  /** The model's answer, unvalidated beyond the driver's own contract check. */
  answer: unknown;
}

export function draftKey(slot: string, topicId: string): string {
  return `raw/${slot}/summarize/${topicId}.json`;
}

/** The output of an earlier step of this slot, by name. */
export function outputOf<T>(ctx: StepContext, step: string): T {
  const out = ctx.outputs.get(step);
  if (out === undefined || out === null) throw new Error(`${ctx.slot}: no ${step} output`);
  return out as T;
}

/**
 * A topic's echoes first seen in `slot` or earlier, oldest first. An echo in
 * `pages` has its page text as `page`.
 */
async function topicEchoes(
  db: Db,
  topicId: string,
  slot: string,
  pages: ReadonlyMap<string, string>,
): Promise<DriverEcho[]> {
  const rows = await db
    .select({ id: echoes.id, title: echoes.title, excerpt: echoes.excerpt })
    .from(echoes)
    .where(and(eq(echoes.topicId, topicId), lte(echoes.firstSlot, slot)))
    .orderBy(asc(echoes.firstSeenAt), asc(echoes.id));
  return rows.map((e) => {
    const echo: DriverEcho = { id: e.id, title: e.title };
    if (e.excerpt) echo.summary = e.excerpt;
    const page = pages.get(e.id);
    if (page) echo.page = page;
    return echo;
  });
}

export function summarizeStep(deps: SummarizeDeps): Step {
  return {
    name: "summarize",
    async run(ctx): Promise<SummarizeOutput> {
      const { settings } = await readSettings(ctx.db, ctx.now());
      const output: SummarizeOutput = { drafted: [], failed: [] };
      const driver = deps.driver;
      const queue = deps.queue ?? null;
      if (driver === null && queue === null) return { ...output, skipped: true };
      const on =
        queue !== null &&
        (await queueOn(deps.blobs, ctx.now(), settings.queueFallbackMinutes, queue.promptVersion));
      const fallbackMs = settings.queueFallbackMinutes * 60_000;
      const enrich = ctx.outputs.get("enrich") as EnrichOutput | null | undefined;
      const enriched = new Set((enrich?.read ?? []).map((r) => r.topicId));
      const noBudget = new Set(enrich?.noBudget ?? []);

      const writeDraft = async (draft: Draft) => {
        await deps.blobs.put(
          draftKey(ctx.slot, draft.topicId),
          JSON.stringify(draft),
          "application/json",
        );
        output.drafted.push({ topicId: draft.topicId, reason: draft.reason });
      };

      /**
       * A job's answer as the draft; "gone" when retention removed its blobs,
       * "invalid" when the answer fails the check.
       */
      const draftFromJob = async (
        q: SummarizeQueue,
        job: ModelJob,
        reason: SummaryReason,
        current: ReadonlySet<string>,
      ): Promise<Draft | "gone" | "invalid"> => {
        const [request, answer] = await Promise.all([
          readRequest(deps.blobs, job),
          readAnswer(deps.blobs, job),
        ]);
        if (request === null || answer === null) return "gone";
        // Offered by the job and still the wave's (invariant 2).
        const offered = request.echoes.map((e) => e.id).filter((id) => current.has(id));
        const checked = checkAnswer(answer.answer, offered);
        if (!checked.ok) return "invalid";
        return {
          topicId: job.topicId,
          reason,
          first: request.first,
          offered,
          languages: [...request.languages],
          sourceTextRead: request.echoes.some((e) => typeof e.page === "string" && e.page !== ""),
          provider: q.name,
          model: reportedModel(job.model),
          promptVersion: job.promptVersion,
          answer: checked.value,
        };
      };

      /**
       * The queue's part for one wave: "drafted" (its answer is the draft),
       * "queued" (the wave stays due) or "chain" (call the chain).
       */
      const fromQueue = async (
        q: SummarizeQueue,
        topicId: string,
        reason: SummaryReason,
        request: JobRequest,
      ): Promise<"drafted" | "queued" | "chain"> => {
        const current = new Set(request.echoes.map((e) => e.id));
        /** Ends a job; its usage row only when this writer moved it. */
        const end = async (job: ModelJob, to: "expired" | "rejected") => {
          if (await moveJob(ctx.db, job.id, job.status, to)) {
            await recordCalls(ctx, "summarize", [
              jobCall(q.name, job, to === "rejected" ? "invalid" : "error"),
            ]);
            return true;
          }
          return false;
        };
        // A retried attempt of this slot reads the answer it already used.
        const used = await usedInSlot(ctx.db, topicId, ctx.slot);
        if (used) {
          const draft = await draftFromJob(q, used, reason, current);
          if (typeof draft === "object") {
            await writeDraft(draft);
            return "drafted";
          }
        }
        let job = await openJob(ctx.db, topicId);
        // Made for another reason, or (pending) for a prompt the runner no
        // longer asks for: it can never be used, so it ends now.
        const stale =
          job !== null &&
          (job.reason !== reason ||
            (job.status === "pending" && job.promptVersion !== q.promptVersion));
        if (job && stale) {
          if (!(await end(job, "expired"))) return "queued";
          job = null;
        }
        if (job === null) {
          if (!on) return "chain";
          await createJob(
            ctx.db,
            deps.blobs,
            { topicId, reason, slot: ctx.slot, promptVersion: q.promptVersion, now: ctx.now() },
            request,
          );
          return "queued";
        }
        if (job.status === "answered") {
          const draft = await draftFromJob(q, job, reason, current);
          if (typeof draft === "object") {
            if (await moveJob(ctx.db, job.id, "answered", "used", { usedSlot: ctx.slot })) {
              await recordCalls(ctx, "summarize", [jobCall(q.name, job, "ok")]);
              await writeDraft(draft);
              return "drafted";
            }
            return "chain";
          }
          await end(job, draft === "invalid" ? "rejected" : "expired");
          return "chain";
        }
        if (job.status === "pending" && on && ctx.now() - job.createdAt < fallbackMs)
          return "queued";
        // Pending too long or with the queue off, or failed on the runner.
        if (await end(job, "expired")) return "chain";
        // Answered in the meantime: its answer is used by the next run.
        return "queued";
      };

      for (const { topicId, reason } of outputOf<SelectOutput>(ctx, "select").selected) {
        const topic = await ctx.db
          .select({ name: topics.name, formedAt: topics.formedAt })
          .from(topics)
          .where(eq(topics.id, topicId))
          .get();
        // A first summary waits a while for a read page (#663).
        if (
          topic &&
          reason === "formed" &&
          noBudget.has(topicId) &&
          topic.formedAt !== null &&
          slotStart(ctx.slot) - topic.formedAt < settings.firstSummaryWaitHours * 3_600_000
        ) {
          output.awaitingPages = [...(output.awaitingPages ?? []), topicId];
          continue;
        }
        const pages = enriched.has(topicId)
          ? await readEnriched(deps.blobs, ctx.slot, topicId)
          : new Map<string, string>();
        const cited = topic ? await topicEchoes(ctx.db, topicId, ctx.slot, pages) : [];
        if (!topic || cited.length === 0) {
          output.failed.push(topicId);
          continue;
        }
        const first = reason === "formed";
        // A language repeated in settings is asked for once. The model never
        // writes Traditional Chinese: it writes `zh`, which code converts (ADR 0032).
        const languages = modelLanguages(settings.languages);
        const input: JobRequest = { name: topic.name, echoes: cited, languages, first };

        if (queue !== null) {
          const part = await fromQueue(queue, topicId, reason, input);
          if (part === "drafted") continue;
          if (part === "queued") {
            output.queued = [...(output.queued ?? []), topicId];
            continue;
          }
        }
        if (driver === null) {
          output.noChain = [...(output.noChain ?? []), topicId];
          continue;
        }
        let answer: Awaited<ReturnType<ModelDriver["summarize"]>>;
        try {
          answer = await driver.summarize(input);
        } catch (err) {
          // The error may quote the model's answer: count it and record its
          // calls (no text in them, #48), keep nothing else.
          await recordCalls(ctx, "summarize", callsOf(err));
          output.failed.push(topicId);
          continue;
        }
        await recordCalls(ctx, "summarize", answer.calls);
        await writeDraft({
          topicId,
          reason,
          first,
          offered: cited.map((e) => e.id),
          languages,
          sourceTextRead: cited.some((e) => pages.has(e.id)),
          provider: answer.provider,
          model: answer.model,
          promptVersion: answer.promptVersion,
          answer: answer.value,
        });
      }
      // Only the queue, and it off: a step that drafted nothing had no model.
      if (driver === null && !on && output.drafted.length === 0)
        return { drafted: [], failed: output.failed, skipped: true };
      return output;
    },
  };
}

/**
 * The languages the model is asked to write for `languages`, each once, in
 * order: `zh-Hant` is asked for as `zh`, its source (ADR 0032).
 */
export function modelLanguages(languages: readonly Language[]): ModelLanguage[] {
  return [...new Set(languages)];
}
