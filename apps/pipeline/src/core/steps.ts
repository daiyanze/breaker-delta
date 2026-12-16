/**
 * The steps of one run, in order (#36): sources -> scan -> ingest -> assign
 * -> compute -> publish-board -> changes -> select -> enrich -> summarize ->
 * validate -> commit -> publish -> mail -> forget -> retention -> legacy-import
 * -> traditional. Traditional (ADR 0032) adds the Traditional Chinese text of
 * summaries and notes written before it was written with them (`traditional.ts`).
 * Legacy-import (ADR 0029) imports the pre-1.0 export while it is in the blob
 * store, a batch a run, and reads one key otherwise (`legacy-import.ts`). Mail (#157)
 * queues and sends the day's editions once mail is on (`mail/step.ts`). Sources (ADR 0021,
 * #325) writes the source list into the database first; a write it cannot
 * make fails the run before scan. Both publish steps purge the site's cached
 * pages (#70): publish-board as soon as compute wrote the board, publish once
 * commit published the summaries. Enrich (#45) fetches evidence pages for the
 * waves select chose; a page it cannot fetch does not fail it.
 *
 * Each step reads ids and counts from the outputs of the steps before it
 * (`run_steps`, kept by the runner) and the rows they wrote, never fetched
 * text (invariant 6), so any step can be retried or resumed on its own.
 *
 * A model failure does not fail a step: assign leaves the echoes of a failed
 * batch without a topic, and summarize leaves a wave whose call failed
 * without a draft. Neither is lost: assign takes every echo with no topic
 * next run, and select finds the wave still due, though under a full
 * budget it can wait behind other waves (`selectForSummary`). So compute, which
 * writes the board (`wave_points`, topic states), runs whatever the model
 * does, and the run goes on to publish and retention. With no model for a
 * task (its chain in settings is empty, #42) its step is skipped the same
 * way, without a call.
 */
import type { Blobs, Database, SiteCache } from "@bd/ports";
import type { Adapter } from "../sources/adapter.ts";
import type { ListedGroup } from "../sources/launch-groups.ts";
import { assignStep } from "./assign.ts";
import { attendStep } from "./attend.ts";
import { changesStep } from "./changes.ts";
import { commitStep } from "./commit.ts";
import { computeStep } from "./compute.ts";
import { enrichStep } from "./enrich.ts";
import { ingestStep } from "./ingest.ts";
import { legacyImportStep } from "./legacy-import.ts";
import { type MailDeps, mailStep } from "./mail/step.ts";
import type { RunModel } from "./model.ts";
import { boardPublishStep, publishStep } from "./publish.ts";
import { retentionStep } from "./retention.ts";
import type { Step } from "./runner.ts";
import { scanStep } from "./scan.ts";
import { selectStep } from "./select.ts";
import { sourcesStep } from "./sources.ts";
import { forgetStep } from "./subscribe/forget.ts";
import { summarizeStep } from "./summarize.ts";
import { traditionalStep } from "./traditional.ts";
import { validateStep } from "./validate.ts";

/** The step names of a run, in the order they run. */
export const STEP_NAMES = [
  "sources",
  "scan",
  "ingest",
  "assign",
  "attend",
  "compute",
  "publish-board",
  "changes",
  "select",
  "enrich",
  "summarize",
  "validate",
  "commit",
  "publish",
  "mail",
  "forget",
  "retention",
  "legacy-import",
  "traditional",
] as const;

/** What the steps need from outside: ports, the model and the source list. */
export interface StepDeps {
  blobs: Blobs;
  fetch: typeof fetch;
  /** The model per task; null skips that step (`model.ts`). */
  model: RunModel;
  site: SiteCache;
  groups: readonly ListedGroup[];
  adapters: Readonly<Record<string, Adapter>>;
  /** The mail step's ports; null where there is no private database (it does nothing). */
  mail: MailDeps | null;
  /** The private database, for the forget step; absent or null where there is none (it does nothing). */
  privateDb?: Database | null;
  /**
   * True when `fetch` replays recorded fixtures (`isReplay`): their items'
   * dates are the recording's, so compute does not apply `staleHours`.
   */
  replayedSources?: boolean;
}

export function buildSteps(deps: StepDeps): Step[] {
  const { blobs, adapters } = deps;
  return [
    sourcesStep({ groups: deps.groups }),
    scanStep({ blobs, fetch: deps.fetch, groups: deps.groups, adapters }),
    ingestStep({ blobs, adapters }),
    assignStep({ driver: deps.model.assign, queue: deps.model.assignQueue ?? null, blobs }),
    attendStep({
      driver: deps.model.attend ?? null,
      ...(deps.replayedSources ? { ignoreSourceDates: true } : {}),
    }),
    computeStep(deps.replayedSources ? { ignoreSourceDates: true } : {}),
    boardPublishStep({ site: deps.site }),
    changesStep(),
    selectStep(),
    enrichStep({
      blobs,
      fetch: deps.fetch,
      skip: deps.model.summarize === null && !deps.model.summarizeQueue,
    }),
    summarizeStep({
      driver: deps.model.summarize,
      blobs,
      queue: deps.model.summarizeQueue ?? null,
    }),
    validateStep({ blobs }),
    commitStep({ blobs, groups: deps.groups }),
    publishStep({ site: deps.site }),
    mailStep(deps.mail),
    forgetStep(deps.privateDb ?? null),
    retentionStep({ blobs }),
    legacyImportStep({ blobs, fetch: deps.fetch }),
    traditionalStep(),
  ];
}
