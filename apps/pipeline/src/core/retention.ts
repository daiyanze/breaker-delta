/**
 * The retention step (M1-22, #38): remove echoes that never joined a wave,
 * and scans' raw responses, once they are older than their settings window
 * (`echoRetentionDays`, `rawRetentionDays`; invariant 9). Meant to run last
 * in a run, after everything that reads them.
 *
 * **Echoes.** An echo is removed, with its `echo_metrics` rows, when every
 * one of these holds:
 *
 * - No sighting of it has been recorded for longer than the window: its
 *   `first_seen_at` and its latest `echo_metrics.seen_at` are both older
 *   than the cutoff. Ingest records a sighting only when the group that
 *   owns the echo lists it and its title passes the keyword filters (#27),
 *   and an unchanged heat only every half day (#449), so the latest
 *   `seen_at` can be up to half a day before the last sighting.
 *   So an echo only another group still lists is removed, and the next
 *   ingest creates it again (same id, no topic) under whichever group
 *   lists it first; an echo whose title the desk now filters out is
 *   removed too.
 * - Its topic, if it has one, never became a wave. A topic was a wave when
 *   its state is `up` or `flat`, it has a `formed_at`, a `wave_points` row
 *   says `up` or `flat`, or it has a `wave_formed` event. Any one is enough.
 * - No summary cites it (`summary_evidence`), so published evidence keeps
 *   its echo (invariant 4).
 * - No topic edit names it. A merge or a split writes one row per echo it
 *   moves, so an echo that left a wave topic is kept, and the audit trail
 *   keeps pointing at a row.
 *
 * **Emptied topics** (#459). A topic is removed, with its `wave_points` and
 * `topic_aliases`, once it has no echo left, was created before the echo
 * cutoff, was never a wave, and is deletable (`purge.ts`: no summary, event,
 * prediction or topic edit names it, and no topic was merged into it).
 *
 * Nothing else of the content is deleted: wave topics, summaries, events,
 * predictions, verdicts, corrections and wave topics' points stay
 * (invariants 4 and 5). The schema has no foreign keys (`docs/schema.md`),
 * so nothing cascades either.
 *
 * **Run logs** (#459). Rows of `runs`, `run_steps`, `scan_results` and
 * `model_calls` whose slot started before the run-log cutoff are removed,
 * except what a reader still needs. The cutoff is
 * `max(runLogRetentionDays, reportWindowDays, editionDays + trend days)`
 * days back: the run report reads `reportWindowDays`, and the oldest edition
 * offered reads `trendRuns` runs before it (trend days: those runs at
 * `runIntervalMinutes`, in whole days).
 *
 * - `runs`: the latest finished run and everything after it (the site's
 *   board is the latest finished run), and any run still `running`.
 * - `run_steps`: each step's latest `done` row and anything after it (the
 *   next run and the site read a step's last output), and the steps of a
 *   run still `running`.
 * - `scan_results`: per source group, its first row, its latest
 *   `recentScans` rows (a source's page lists them), and every row from the
 *   start of its current streak, the earlier of its latest good and latest
 *   missed scan (the page's "good since" and "missed since" count from
 *   there). A group with no good scan keeps every row: its page counts all
 *   its misses.
 * - `model_calls`: nothing kept past the cutoff.
 *
 * **Raw responses.** A blob `raw/<slot>/<group>.json` (`rawKey`) is removed
 * once its slot started longer ago than `rawRetentionDays`. Keys under
 * `raw/` whose second part is not a slot id are left alone.
 *
 * The cutoffs come from the step's clock (`ctx.now()`). Both removals are
 * safe to repeat: a retried or resumed attempt removes what is still there.
 */
import { slotId } from "@bd/core";
import { type Db, echoes } from "@bd/db";
import type { Blobs } from "@bd/ports";
import { sql } from "drizzle-orm";
import { deletable, neverWave, PURGE_CHUNK, purgeTopicStatements } from "./purge.ts";
import type { Step } from "./runner.ts";
import { slotStart } from "./scan.ts";
import { readSettings } from "./settings.ts";

export interface RetentionDeps {
  blobs: Blobs;
}

/** What the step returns; the runner stores it in `run_steps.output`. Counts only. */
export interface RetentionOutput {
  echoesRemoved: number;
  /** Emptied topics that never became a wave (#459). */
  topicsRemoved: number;
  /** Run-log rows removed, per table (#459). */
  runLogsRemoved: { runs: number; runSteps: number; scanResults: number; modelCalls: number };
  rawRemoved: number;
}

const DAY = 86_400_000;

const CHUNK = PURGE_CHUNK;

const SLOT_ID = /^\d{8}T\d{4}$/;

export function retentionStep(deps: RetentionDeps): Step {
  return {
    name: "retention",
    async run(ctx): Promise<RetentionOutput> {
      const nowMs = ctx.now();
      const { settings } = await readSettings(ctx.db, nowMs);

      const echoCutoff = nowMs - settings.echoRetentionDays * DAY;
      const expired = await ctx.db
        .select({ id: echoes.id })
        .from(echoes)
        .where(sql`${echoes.firstSeenAt} < ${echoCutoff}
          AND NOT EXISTS (SELECT 1 FROM echo_metrics m
            WHERE m.echo_id = ${echoes.id} AND m.seen_at >= ${echoCutoff})
          AND NOT EXISTS (SELECT 1 FROM summary_evidence s WHERE s.echo_id = ${echoes.id})
          AND NOT EXISTS (SELECT 1 FROM topic_edits t WHERE t.echo_id = ${echoes.id})
          AND (${echoes.topicId} IS NULL OR ${neverWave(sql`${echoes.topicId}`)})`);

      const ids = expired.map((e) => e.id);
      const writes = [];
      for (let i = 0; i < ids.length; i += CHUNK) {
        const part = JSON.stringify(ids.slice(i, i + CHUNK));
        writes.push(
          ctx.db.run(sql`DELETE FROM echo_metrics
            WHERE echo_id IN (SELECT value FROM json_each(${part}))`),
          ctx.db.run(sql`DELETE FROM echoes WHERE id IN (SELECT value FROM json_each(${part}))`),
        );
      }
      const [first, ...rest] = writes;
      // One batch: an echo and its heat records go together.
      if (first) await ctx.db.batch([first, ...rest]);

      const emptied = await ctx.db.values<[string]>(sql`SELECT t.id FROM topics t
        WHERE t.created_at < ${echoCutoff} AND t.merged_into IS NULL
          AND NOT EXISTS (SELECT 1 FROM echoes e WHERE e.topic_id = t.id)
          AND ${neverWave(sql.raw("t.id"))} AND ${deletable(sql.raw("t.id"))}`);
      const [firstPurge, ...restPurge] = purgeTopicStatements(
        ctx.db,
        emptied.map(([id]) => id),
      );
      if (firstPurge) await ctx.db.batch([firstPurge, ...restPurge]);

      // The oldest edition offered reads `trendRuns` runs before it.
      const trendDays = Math.ceil((settings.trendRuns * settings.runIntervalMinutes) / 1440);
      const logDays = Math.max(
        settings.runLogRetentionDays,
        settings.reportWindowDays,
        settings.editionDays + trendDays,
      );
      const runLogsRemoved = await trimRunLogs(
        ctx.db,
        slotId(nowMs - logDays * DAY, 1),
        settings.recentScans,
      );

      const rawCutoff = nowMs - settings.rawRetentionDays * DAY;
      let rawRemoved = 0;
      for (const key of await deps.blobs.list("raw/")) {
        const slot = key.split("/")[1] ?? "";
        if (!SLOT_ID.test(slot) || slotStart(slot) >= rawCutoff) continue;
        await deps.blobs.delete(key);
        rawRemoved++;
      }

      return {
        echoesRemoved: ids.length,
        topicsRemoved: emptied.length,
        runLogsRemoved,
        rawRemoved,
      };
    },
  };
}

/** Rowids per table that the run-log rules above remove, given the cutoff slot. */
function runLogRows(cutoff: string, recentScans: number) {
  return {
    runs: sql`SELECT rowid AS id FROM runs WHERE slot < ${cutoff} AND status <> 'running'
      AND slot < (SELECT MAX(slot) FROM runs WHERE status = 'done')`,
    runSteps: sql`SELECT rowid AS id FROM run_steps s WHERE s.slot < ${cutoff}
      AND s.slot NOT IN (SELECT slot FROM runs WHERE status = 'running')
      AND s.slot < (SELECT MAX(r.slot) FROM run_steps r WHERE r.step = s.step AND r.status = 'done')`,
    scanResults: sql`SELECT id FROM (
        SELECT id, slot,
          ROW_NUMBER() OVER (PARTITION BY group_id ORDER BY slot DESC, id DESC) AS latest,
          ROW_NUMBER() OVER (PARTITION BY group_id ORDER BY slot, id) AS earliest,
          MAX(CASE WHEN ok = 1 THEN slot END) OVER (PARTITION BY group_id) AS good,
          MAX(CASE WHEN ok = 0 THEN slot END) OVER (PARTITION BY group_id) AS missed
        FROM scan_results
        WHERE slot <= (SELECT MAX(slot) FROM runs WHERE status = 'done')
          AND EXISTS (SELECT 1 FROM scan_results o WHERE o.slot < ${cutoff}))
      WHERE slot < ${cutoff} AND latest > ${recentScans} AND earliest > 1 AND good IS NOT NULL
        AND slot < COALESCE(MIN(good, missed), good)`,
    modelCalls: sql`SELECT rowid AS id FROM model_calls WHERE slot < ${cutoff}`,
  } as const;
}

const TABLES = {
  runs: "runs",
  runSteps: "run_steps",
  scanResults: "scan_results",
  modelCalls: "model_calls",
} as const;

async function trimRunLogs(
  db: Db,
  cutoff: string,
  recentScans: number,
): Promise<RetentionOutput["runLogsRemoved"]> {
  const rows = runLogRows(cutoff, recentScans);
  // Picked first, removed after: the rules read the rows they remove
  // (`runs` reads the latest run; `run_steps` reads `runs`).
  const picked = {} as Record<keyof typeof TABLES, number[]>;
  for (const key of Object.keys(TABLES) as (keyof typeof TABLES)[]) {
    picked[key] = (await db.values<[number]>(rows[key])).map(([id]) => Number(id));
  }
  const writes = [];
  for (const key of Object.keys(TABLES) as (keyof typeof TABLES)[]) {
    const ids = picked[key];
    for (let i = 0; i < ids.length; i += CHUNK) {
      const part = JSON.stringify(ids.slice(i, i + CHUNK));
      writes.push(
        db.run(sql`DELETE FROM ${sql.raw(TABLES[key])}
          WHERE rowid IN (SELECT value FROM json_each(${part}))`),
      );
    }
  }
  const [first, ...rest] = writes;
  if (first) await db.batch([first, ...rest]);
  return {
    runs: picked.runs.length,
    runSteps: picked.runSteps.length,
    scanResults: picked.scanResults.length,
    modelCalls: picked.modelCalls.length,
  };
}
