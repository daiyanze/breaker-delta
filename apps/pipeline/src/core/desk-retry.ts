/**
 * The desk's "Retry this slot" (#453, ADR 0018 amendment): an editor repairs
 * the latest slot without waiting for the next one. This marks the retry and
 * audits it; the run is `retry.ts`, at the pipeline's next tick.
 *
 * - **Which slot.** Only the latest run, by start time, checked again in the
 *   mark itself. An older slot's later steps would rebuild a board that
 *   newer runs have moved past.
 * - **Not alongside a run.** Refused while a runner holds the run's lease (a
 *   tick or a retry) or a retry of it is pending. The mark is one
 *   conditional statement, so of two retries sent at once one is marked and
 *   the other answers `running`.
 * - **Nothing to do.** A done run with no missed group (`scan_results.ok =
 *   0`, the groups the Scans tab lists as not answering) and no failed step
 *   answers `nothing` and marks nothing. A missed group switched off at the
 *   desk is not counted: a retry does not fetch it.
 * - **How often.** At most `deskSlotRetriesPerHour` retries are marked in any
 *   60 minutes (invariant 9), counted from the audit log. Only a marked
 *   retry is audited, in the same transaction as the mark.
 *
 * `RetryPorts.start` then asks the adapter for a tick: locally it runs the
 * retry at once; on Cloudflare the next cron tick does (`NO_RETRY`).
 */
import type { Db } from "@bd/db";
import type { Database, DeskEditor, DeskRetryResult } from "@bd/ports";
import { sql } from "drizzle-orm";
import { peekSettings } from "./settings.ts";

/** What the action needs from the adapter. */
export interface RetryPorts {
  /** Starts a tick now without waiting for it; it runs the pending retry. */
  start: () => void;
}

/** The next scheduled tick runs the retry (Cloudflare, tests, previews). */
export const NO_RETRY: RetryPorts = { start: () => {} };

const HOUR = 60 * 60 * 1000;

const LATEST = `SELECT slot, status, lease_until AS leaseUntil,
  (retried_at IS NOT NULL AND (finished_at IS NULL OR finished_at < retried_at)) AS pending
FROM runs ORDER BY started_at DESC, slot DESC LIMIT 1`;

const MISSED = `SELECT COUNT(*) AS n FROM scan_results r
LEFT JOIN source_groups g ON g.id = r.group_id
WHERE r.slot = ? AND r.ok = 0 AND COALESCE(g.enabled, 1) = 1`;

export async function retryDeskSlot(
  database: Database,
  db: Db,
  now: number,
  editor: DeskEditor,
  slot: string,
  ports: RetryPorts,
): Promise<DeskRetryResult> {
  const latest = await database.first<{
    slot: string;
    status: string;
    leaseUntil: number | null;
    pending: number;
  }>(LATEST);
  if (latest === null || typeof slot !== "string" || latest.slot !== slot) {
    return { kind: "unknown" };
  }
  const held = latest.leaseUntil !== null && Number(latest.leaseUntil) >= now;
  if (held || Number(latest.pending) === 1) return { kind: "running" };
  const missed = await database.first<{ n: number }>(MISSED, slot);
  const groups = Number(missed?.n ?? 0);
  const failedSteps = await database.first<{ n: number }>(
    "SELECT COUNT(*) AS n FROM run_steps WHERE slot = ? AND status = 'failed'",
    slot,
  );
  if (groups === 0 && Number(failedSteps?.n ?? 0) === 0 && latest.status === "done") {
    return { kind: "nothing" };
  }

  const limit = (await peekSettings(db)).deskSlotRetriesPerHour;
  const recent = await database.all<{ at: number }>(
    `SELECT at FROM desk_audit WHERE action = 'retry_slot' AND at > ?
     ORDER BY at DESC LIMIT ?`,
    now - HOUR,
    limit,
  );
  if (recent.length >= limit) {
    // The oldest retry of the last `limit` leaves the window first.
    return { kind: "limited", until: Number(recent.at(-1)?.at ?? now) + HOUR };
  }

  // `request` tells this call's audit row from one sent in the same
  // millisecond by the same editor.
  const request = crypto.randomUUID();
  const detail = JSON.stringify({ slot, groups, request });
  // One transaction: the mark, then its audit row only when this mark took.
  // A run that finished at `now` or later is not marked: its retry would not
  // be pending.
  await db.batch([
    db.run(sql`UPDATE runs SET retries = retries + 1, retried_at = ${now}, retried_by = ${editor.id}
      WHERE slot = ${slot} AND (lease_until IS NULL OR lease_until < ${now})
        AND (finished_at IS NULL OR finished_at < ${now})
        AND NOT (retried_at IS NOT NULL AND (finished_at IS NULL OR finished_at < retried_at))
        AND NOT EXISTS (SELECT 1 FROM runs newer WHERE newer.started_at > runs.started_at
          OR (newer.started_at = runs.started_at AND newer.slot > runs.slot))`),
    db.run(sql`INSERT INTO desk_audit (editor, method, action, detail, at)
      SELECT ${editor.id}, ${editor.method}, 'retry_slot', ${detail}, ${now}
      FROM runs WHERE slot = ${slot} AND retried_at = ${now} AND retried_by = ${editor.id}
        AND (finished_at IS NULL OR finished_at < retried_at)
        AND NOT EXISTS (SELECT 1 FROM desk_audit WHERE action = 'retry_slot' AND at = ${now}
          AND editor = ${editor.id} AND json_extract(detail, '$.slot') = ${slot})`),
  ]);
  const marked = await database.first<{ n: number }>(
    `SELECT COUNT(*) AS n FROM desk_audit
     WHERE action = 'retry_slot' AND at = ? AND json_extract(detail, '$.request') = ?`,
    now,
    request,
  );
  if (Number(marked?.n ?? 0) !== 1) {
    // Not marked: a newer slot opened since the read above, or a runner took it.
    const latestNow = await database.first<{ slot: string }>(LATEST);
    return latestNow?.slot === slot ? { kind: "running" } : { kind: "unknown" };
  }
  ports.start();
  return { kind: "started", groups };
}
