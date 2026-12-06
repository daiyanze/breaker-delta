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
 * Nothing is stored: an alert exists while its condition holds, so reading
 * the report twice gives the same list, and nothing has to be cleared by
 * hand. Each alert is mailed to the owner once (`mail/alert-mail.ts`).
 *
 * Only slots, step names, ids and times are read, never `run_steps.error`,
 * `verdicts.reason` or other text (invariant 6).
 */
import type { Settings } from "@bd/contracts";
import { type Db, runs, verdicts } from "@bd/db";
import { and, asc, desc, eq, gt, sql } from "drizzle-orm";

const DAY_MS = 86_400_000;

export type Alert =
  | { kind: "no-run"; lastSlot: string; lastStartedAt: number; since: number }
  | { kind: "run-failed"; slot: string; step: string | null; since: number }
  | { kind: "verdict-waiting"; verdictId: string; predictionId: string; since: number };

type AlertSettings = Pick<
  Settings,
  "runIntervalMinutes" | "alertMissedRuns" | "alertVerdictWaitDays"
>;

export async function alerts(db: Db, nowMs: number, settings: AlertSettings): Promise<Alert[]> {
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

  return out;
}
