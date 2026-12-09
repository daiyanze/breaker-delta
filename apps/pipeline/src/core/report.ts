/**
 * The run report (M2-12, #53): aggregate metrics over the last
 * `reportWindowDays` days of runs, for the owner. `/__report` serves it,
 * behind `REPORT_TOKEN` (`app.ts`).
 *
 * The window is whole UTC days of the run's slot, as `usageByDay` counts
 * them: the day `nowMs` falls in and the `days - 1` days before it.
 *
 * Only counts, durations, token sums, step names, provider and model names,
 * fetch group ids, slots, verdict outcomes and days are read. No column that
 * can hold fetched text, a URL, a model's answer, an error message or a
 * subscriber is selected (`run_steps.output`, `run_steps.error`,
 * `scan_results.error`, `predictions.criterion` and `verdicts.reason`
 * included), so none can reach the report (invariant 6, ADR 0010).
 *
 * `sources` and `reviews` (M4-13, #86) are what the weekly self-check
 * workflow reports as source health and review statistics.
 */
import type { Settings } from "@bd/contracts";
import { type Db, predictions, runSteps, runs, scanResults, verdicts } from "@bd/db";
import { asc, type SQLWrapper, sql } from "drizzle-orm";
import { type Alert, alerts, type QueueAlertInput } from "./alerts.ts";
import { type DailyUsage, usageByDay } from "./usage.ts";

const DAY_MS = 86_400_000;

export interface RunReport {
  window: {
    days: number;
    /** First and last day covered, `YYYYMMDD` in UTC, inclusive. */
    fromDay: string;
    toDay: string;
  };
  runs: {
    total: number;
    done: number;
    failed: number;
    running: number;
    /** Over the runs that finished (`done` or `failed`). Null when none did. */
    averageDurationMs: number | null;
    maxDurationMs: number | null;
  };
  /**
   * Runs per day that had any, oldest first. `rowsWritten`: the rows the
   * day's runs wrote, steps and the runner's own records included, as D1
   * bills them (#449; `runs.rows_written`, which for a resumed run counts
   * only the invocation that finished it); null when no run that day
   * recorded it (local SQLite, or before it was recorded). It leaves out
   * what the runner cannot count (see `runner.ts`), the desk's writes and
   * the private database, so D1's own dashboard is the bill.
   */
  days: { day: string; runs: number; done: number; failed: number; rowsWritten: number | null }[];
  /** Per step name: recorded results, attempts and the rows its attempts wrote (`run_steps.rows_written`). */
  steps: {
    step: string;
    done: number;
    failed: number;
    attempts: number;
    rowsWritten: number | null;
  }[];
  /** Model calls per day, task, provider and model (`usageByDay`). */
  models: DailyUsage[];
  /**
   * Source health: per fetch group the scan step tried in the window, its
   * scans, how many were good and missed, items read, and its last good
   * slot ever (null when it never had one).
   */
  sources: {
    group: string;
    scans: number;
    ok: number;
    missed: number;
    items: number;
    lastOkSlot: string | null;
  }[];
  /**
   * Review statistics: predictions registered and falling due in the
   * window, those due by now with no verdict at all, and verdicts decided in
   * the window by outcome and status.
   */
  reviews: {
    registered: number;
    due: number;
    overdue: number;
    verdicts: { outcome: string; status: string; count: number }[];
  };
  /** The conditions the owner must hear about now (`alerts.ts`, #84). */
  alerts: Alert[];
}

/** `YYYYMMDD` of the UTC day `ms` falls in. */
function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10).replaceAll("-", "");
}

export async function runReport(
  db: Db,
  nowMs: number,
  settings: Pick<
    Settings,
    "reportWindowDays" | "runIntervalMinutes" | "alertMissedRuns" | "alertVerdictWaitDays"
  > &
    Partial<Pick<Settings, "summarizeProviders" | "queueFallbackMinutes">>,
  queue?: QueueAlertInput | null,
): Promise<RunReport> {
  const days = settings.reportWindowDays;
  const fromDay = utcDay(nowMs - (days - 1) * DAY_MS);
  const toDay = utcDay(nowMs);

  const runDay = sql<string>`substr(${runs.slot}, 1, 8)`;
  const inWindow = sql`${runDay} >= ${fromDay} AND ${runDay} <= ${toDay}`;
  const duration = sql`CASE WHEN ${runs.finishedAt} IS NOT NULL THEN ${runs.finishedAt} - ${runs.startedAt} END`;
  const totals = await db
    .select({
      total: sql<number>`count(*)`,
      done: sql<number>`coalesce(sum(${runs.status} = 'done'), 0)`,
      failed: sql<number>`coalesce(sum(${runs.status} = 'failed'), 0)`,
      running: sql<number>`coalesce(sum(${runs.status} = 'running'), 0)`,
      averageDurationMs: sql<number | null>`avg(${duration})`,
      maxDurationMs: sql<number | null>`max(${duration})`,
    })
    .from(runs)
    .where(inWindow)
    .get();

  const perDay = await db
    .select({
      day: runDay,
      runs: sql<number>`count(*)`,
      done: sql<number>`sum(${runs.status} = 'done')`,
      failed: sql<number>`sum(${runs.status} = 'failed')`,
      rowsWritten: sql<number | null>`sum(${runs.rowsWritten})`,
    })
    .from(runs)
    .where(inWindow)
    .groupBy(runDay)
    .orderBy(asc(runDay));

  const stepDay = sql<string>`substr(${runSteps.slot}, 1, 8)`;
  const steps = await db
    .select({
      step: runSteps.step,
      done: sql<number>`sum(${runSteps.status} = 'done')`,
      failed: sql<number>`sum(${runSteps.status} = 'failed')`,
      attempts: sql<number>`sum(${runSteps.attempts})`,
      rowsWritten: sql<number | null>`sum(${runSteps.rowsWritten})`,
    })
    .from(runSteps)
    .where(sql`${stepDay} >= ${fromDay} AND ${stepDay} <= ${toDay}`)
    .groupBy(runSteps.step)
    .orderBy(asc(runSteps.step));

  // The two correlated subqueries name the outer table in raw SQL: drizzle
  // writes a column of the selected table without its table name.
  const scanDay = sql<string>`substr(${scanResults.slot}, 1, 8)`;
  const lastOk = sql<string | null>`(SELECT max(s.slot) FROM scan_results s
    WHERE s.group_id = scan_results.group_id AND s.ok = 1)`;
  const sources = await db
    .select({
      group: scanResults.groupId,
      scans: sql<number>`count(*)`,
      ok: sql<number>`sum(${scanResults.ok} = 1)`,
      missed: sql<number>`sum(${scanResults.ok} = 0)`,
      items: sql<number>`sum(${scanResults.itemCount})`,
      lastOkSlot: lastOk,
    })
    .from(scanResults)
    .where(sql`${scanDay} >= ${fromDay} AND ${scanDay} <= ${toDay}`)
    .groupBy(scanResults.groupId)
    .orderBy(asc(scanResults.groupId));

  // The same days in milliseconds: from the first day's start to the end
  // of the last.
  const fromMs = Date.UTC(
    Number(fromDay.slice(0, 4)),
    Number(fromDay.slice(4, 6)) - 1,
    Number(fromDay.slice(6, 8)),
  );
  const toMs = fromMs + days * DAY_MS;
  const between = (col: SQLWrapper) => sql`${col} >= ${fromMs} AND ${col} < ${toMs}`;
  const reviewTotals = await db
    .select({
      registered: sql<number>`coalesce(sum(${between(predictions.registeredAt)}), 0)`,
      due: sql<number>`coalesce(sum(${between(predictions.dueAt)}), 0)`,
      overdue: sql<number>`coalesce(sum(${predictions.dueAt} <= ${nowMs} AND NOT EXISTS
        (SELECT 1 FROM verdicts v WHERE v.prediction_id = predictions.id)), 0)`,
    })
    .from(predictions)
    .get();
  const verdictRows = await db
    .select({
      outcome: verdicts.outcome,
      status: verdicts.status,
      count: sql<number>`count(*)`,
    })
    .from(verdicts)
    .where(between(verdicts.decidedAt))
    .groupBy(verdicts.outcome, verdicts.status)
    .orderBy(asc(verdicts.outcome), asc(verdicts.status));

  const orNull = (v: number | null | undefined) =>
    v === null || v === undefined ? null : Math.round(Number(v));
  return {
    window: { days, fromDay, toDay },
    runs: {
      total: Number(totals?.total ?? 0),
      done: Number(totals?.done ?? 0),
      failed: Number(totals?.failed ?? 0),
      running: Number(totals?.running ?? 0),
      averageDurationMs: orNull(totals?.averageDurationMs),
      maxDurationMs: orNull(totals?.maxDurationMs),
    },
    days: perDay.map((d) => ({
      day: d.day,
      runs: Number(d.runs),
      done: Number(d.done),
      failed: Number(d.failed),
      rowsWritten: orNull(d.rowsWritten),
    })),
    steps: steps.map((s) => ({
      step: s.step,
      done: Number(s.done),
      failed: Number(s.failed),
      attempts: Number(s.attempts),
      rowsWritten: orNull(s.rowsWritten),
    })),
    models: await usageByDay(db, { fromDay, toDay }),
    sources: sources.map((g) => ({
      group: g.group,
      scans: Number(g.scans),
      ok: Number(g.ok),
      missed: Number(g.missed),
      items: Number(g.items),
      lastOkSlot: g.lastOkSlot ?? null,
    })),
    reviews: {
      registered: Number(reviewTotals?.registered ?? 0),
      due: Number(reviewTotals?.due ?? 0),
      overdue: Number(reviewTotals?.overdue ?? 0),
      verdicts: verdictRows.map((v) => ({
        outcome: v.outcome,
        status: v.status,
        count: Number(v.count),
      })),
    },
    alerts: await alerts(db, nowMs, settings, queue),
  };
}
