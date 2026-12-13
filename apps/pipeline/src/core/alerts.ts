/**
 * Alerts (M4-11, #84): the conditions the owner must hear about, worked out
 * from what the database holds at `nowMs`. The run report (`/__report`,
 * `report.ts`) lists them as `alerts`, one entry per condition:
 *
 * - `no-run`: no run has started for more than `alertMissedRuns` run
 *   intervals. One entry, naming the last run's slot. Before the first run
 *   there is none. A run that is stuck holding its slot counts as
 *   started; it shows as `running` in the report's totals instead.
 * - `run-failed`: a run ended failed and no run has finished `done` since.
 *   "Since" is by finishing time, so runs that overlap are judged by when
 *   they ended. One entry per such run, naming its slot and the step that failed. A
 *   step that failed and then passed on a retry is not a failed run. The
 *   next run that finishes clears them; the failure stays in the report's
 *   `runs.failed` count.
 * - `verdict-waiting`: a verdict the review step proposed has waited more
 *   than `alertVerdictWaitDays` days with no later verdict on its prediction
 *   (the desk's ruling is a new row, ADR 0013). One entry per
 *   verdict, naming it and its prediction.
 *
 * - `queue-silent` (ADR 0025, #457; ADR 0030 for assign, one entry per task
 *   whose chain starts with the queue): the job queue is first in the summarize
 *   chain, but the runner has made no valid poll (one with the current
 *   prompt version) for more than `queueFallbackMinutes`. One entry, naming
 *   the last valid poll, if any, and the current prompt version, so a new
 *   version that the runner has not caught up with is mailed again.
 * - `queue-misses`: of the jobs made in the last day that have ended, at
 *   least `alertQueueMissMin` and more than half ended failed, rejected or
 *   expired (an expiry for a changed reason counts too). One entry per UTC
 *   day.
 *
 * Nothing is stored: an alert exists while its condition holds, so reading
 * the report twice gives the same list, and nothing has to be cleared by
 * hand. Each alert is mailed to the owner once (`mail/alert-mail.ts`).
 *
 * Only slots, step names, ids and times are read, never `run_steps.error`,
 * `verdicts.reason` or other text (invariant 6).
 */
import { QUEUE_URL, type Settings, SettingsSchema } from "@bd/contracts";
import { assignJobs, type Db, modelJobs, runs, verdicts } from "@bd/db";
import type { Blobs } from "@bd/ports";
import { and, asc, desc, eq, gt, sql } from "drizzle-orm";
import { LAST_POLL_KEY } from "./queue.ts";

const DAY_MS = 86_400_000;

export type Alert =
  | { kind: "no-run"; lastSlot: string; lastStartedAt: number; since: number }
  | { kind: "run-failed"; slot: string; step: string | null; since: number }
  | { kind: "verdict-waiting"; verdictId: string; predictionId: string; since: number }
  | {
      kind: "queue-silent";
      lastPollAt: number | null;
      promptVersion: string | null;
      since: number;
    }
  | { kind: "queue-misses"; day: string; missed: number; ended: number; since: number };

/**
 * The `alertQueueMissMin` default: the fewest ended jobs in a day before
 * `queue-misses` can be raised, when the settings leave it out.
 */
export const QUEUE_MISS_MIN = SettingsSchema.parse({}).alertQueueMissMin;

type AlertSettings = Pick<
  Settings,
  "runIntervalMinutes" | "alertMissedRuns" | "alertVerdictWaitDays"
> &
  Partial<
    Pick<
      Settings,
      "summarizeProviders" | "assignProviders" | "queueFallbackMinutes" | "alertQueueMissMin"
    >
  >;

/** What the queue alerts read besides the database; absent: no queue alerts. */
export interface QueueAlertInput {
  blobs: Blobs;
  /** The summarize prompt's version: a poll with another counts as none. */
  promptVersion: string | null;
  /** The assign prompt's version (ADR 0030); left out: no assign queue alerts. */
  assignPromptVersion?: string | null;
}

export async function alerts(
  db: Db,
  nowMs: number,
  settings: AlertSettings,
  queue?: QueueAlertInput | null,
): Promise<Alert[]> {
  const out: Alert[] = [];

  const last = await db
    .select({ slot: runs.slot, startedAt: runs.startedAt })
    .from(runs)
    .orderBy(desc(runs.startedAt))
    .limit(1)
    .get();
  const allowedGap = settings.alertMissedRuns * settings.runIntervalMinutes * 60_000;
  // With no run ever there is nothing to measure from: a new install that
  // waits for its first-run setup is not an outage.
  if (last && nowMs - last.startedAt > allowedGap) {
    out.push({
      kind: "no-run",
      lastSlot: last.slot,
      lastStartedAt: last.startedAt,
      since: last.startedAt + allowedGap,
    });
  }

  const lastDone = await db
    .select({ finishedAt: runs.finishedAt })
    .from(runs)
    .where(eq(runs.status, "done"))
    .orderBy(desc(runs.finishedAt))
    .limit(1)
    .get();
  const failed = await db
    .select({
      slot: runs.slot,
      finishedAt: runs.finishedAt,
      startedAt: runs.startedAt,
      step: sql<string | null>`(SELECT s.step FROM run_steps s
        WHERE s.slot = runs.slot AND s.status = 'failed' LIMIT 1)`,
    })
    .from(runs)
    .where(
      lastDone?.finishedAt != null
        ? and(eq(runs.status, "failed"), gt(runs.finishedAt, lastDone.finishedAt))
        : eq(runs.status, "failed"),
    )
    .orderBy(asc(runs.startedAt));
  for (const f of failed) {
    out.push({
      kind: "run-failed",
      slot: f.slot,
      step: f.step,
      since: f.finishedAt ?? f.startedAt,
    });
  }

  const waitMs = settings.alertVerdictWaitDays * DAY_MS;
  const waiting = await db
    .select({
      verdictId: verdicts.id,
      predictionId: verdicts.predictionId,
      decidedAt: verdicts.decidedAt,
    })
    .from(verdicts)
    .where(
      and(
        eq(verdicts.status, "proposed"),
        sql`${verdicts.decidedAt} < ${nowMs - waitMs}`,
        sql`NOT EXISTS (SELECT 1 FROM verdicts later
          WHERE later.prediction_id = verdicts.prediction_id
            AND later.decided_at > verdicts.decided_at)`,
      ),
    )
    .orderBy(asc(verdicts.decidedAt), asc(verdicts.id));
  for (const v of waiting) {
    out.push({
      kind: "verdict-waiting",
      verdictId: v.verdictId,
      predictionId: v.predictionId,
      since: v.decidedAt + waitMs,
    });
  }

  const summarizeQueued = settings.summarizeProviders?.[0]?.baseUrl === QUEUE_URL;
  const assignQueued =
    settings.assignProviders?.[0]?.baseUrl === QUEUE_URL &&
    queue?.assignPromptVersion !== undefined;
  if (queue && (summarizeQueued || assignQueued)) {
    out.push(
      ...(await queueAlerts(
        db,
        nowMs,
        settings.queueFallbackMinutes ?? 30,
        settings.alertQueueMissMin ?? QUEUE_MISS_MIN,
        queue,
        { summarize: summarizeQueued, assign: assignQueued },
      )),
    );
  }

  return out;
}

async function queueAlerts(
  db: Db,
  nowMs: number,
  fallbackMinutes: number,
  missMin: number,
  queue: QueueAlertInput,
  tasks: { summarize: boolean; assign: boolean },
): Promise<Alert[]> {
  const out: Alert[] = [];
  let poll: { at?: unknown; promptVersion?: unknown; assignPromptVersion?: unknown } | null = null;
  try {
    const bytes = await queue.blobs.get(LAST_POLL_KEY);
    poll = bytes ? JSON.parse(new TextDecoder().decode(bytes)) : null;
  } catch {
    poll = null;
  }
  const fallbackMs = fallbackMinutes * 60_000;
  /** A silence alert for one task's prompt version, read from the same poll. */
  const silence = (asked: unknown, version: string | null) => {
    const valid =
      poll !== null && typeof poll.at === "number" && (asked ?? null) === version ? poll.at : null;
    if (valid === null || nowMs - valid > fallbackMs) {
      out.push({
        kind: "queue-silent",
        lastPollAt: valid,
        promptVersion: version,
        since: valid === null ? nowMs : valid + fallbackMs,
      });
    }
  };
  if (tasks.summarize) silence(poll?.promptVersion, queue.promptVersion);
  // An assign poll records its version only when the runner asked for it.
  if (tasks.assign) silence(poll?.assignPromptVersion, queue.assignPromptVersion ?? null);
  const counts = async (table: typeof modelJobs | typeof assignJobs) =>
    db
      .select({
        ended: sql<number>`COUNT(*)`,
        missed: sql<number>`SUM(CASE WHEN ${table.status} IN ('failed', 'rejected', 'expired') THEN 1 ELSE 0 END)`,
      })
      .from(table)
      .where(
        and(
          gt(table.createdAt, nowMs - DAY_MS),
          sql`${table.status} IN ('used', 'failed', 'rejected', 'expired')`,
        ),
      )
      .get();
  const parts = [
    ...(tasks.summarize ? [await counts(modelJobs)] : []),
    ...(tasks.assign ? [await counts(assignJobs)] : []),
  ];
  const ended = {
    ended: parts.reduce((n, p) => n + Number(p?.ended ?? 0), 0),
    missed: parts.reduce((n, p) => n + Number(p?.missed ?? 0), 0),
  };
  const total = Number(ended?.ended ?? 0);
  const missed = Number(ended?.missed ?? 0);
  if (total >= missMin && missed * 2 > total) {
    const day = new Date(nowMs).toISOString().slice(0, 10).replaceAll("-", "");
    out.push({ kind: "queue-misses", day, missed, ended: total, since: nowMs });
  }
  return out;
}
