/**
 * The desk's "Retry this slot" (#453, ADR 0018 amendment): an editor repairs
 * the latest slot at once instead of waiting for the next tick. The work is
 * `retry.ts`; this is the action's guards and its audit row.
 *
 * - **Which slot.** Only the latest run, by start time. An older slot's
 *   later steps would rebuild a board that newer runs have moved past.
 * - **Not alongside a run.** Refused while a runner holds the run's lease (a
 *   tick or another retry). The runner checks again when it reopens the run
 *   (`reopenSlot`), so two retries sent at once run once.
 * - **Nothing to do.** A done run with no missed group (`scan_results.ok =
 *   0`, the groups the Scans tab lists as not answering) answers `nothing`
 *   and starts nothing. A failed run with no failed group still runs its
 *   later steps again, fetching nothing.
 * - **How often.** At most `deskSlotRetriesPerHour` retries start in any 60
 *   minutes (invariant 9), counted from the audit log, so a retry cannot be
 *   used to hammer sources or model quotas. The audit row is written in the
 *   statement that counts, so retries sent at once cannot pass the limit
 *   together.
 *
 * The run itself goes on after the answer (`RetryPorts.retry`): on
 * Cloudflare through the pipeline Worker's `waitUntil`, locally in the
 * pipeline's process, after any tick it is running.
 */
import type { Db } from "@bd/db";
import type { Database, DeskEditor, DeskRetryResult } from "@bd/ports";
import { peekSettings } from "./settings.ts";

/** What the action needs from the adapter. */
export interface RetryPorts {
  /** Starts `slot`'s retry now without waiting for it (`Pipeline.retry`). */
  retry: (slot: string, by: string) => void;
}

/** No adapter offered a pipeline to run (tests, previews): nothing starts. */
export const NO_RETRY: RetryPorts = { retry: () => {} };

const HOUR = 60 * 60 * 1000;

/**
 * Writes the audit row only when fewer than ?6 retries started after ?5.
 * Params: ?1 editor, ?2 method, ?3 detail, ?4 now, ?5 since, ?6 limit.
 */
const AUDIT = `INSERT INTO desk_audit (editor, method, action, detail, at)
SELECT ?1, ?2, 'retry_slot', ?3, ?4
WHERE (SELECT COUNT(*) FROM desk_audit WHERE action = 'retry_slot' AND at > ?5) < ?6
RETURNING id`;

export async function retryDeskSlot(
  database: Database,
  db: Db,
  now: number,
  editor: DeskEditor,
  slot: string,
  ports: RetryPorts,
): Promise<DeskRetryResult> {
  const latest = await database.first<{ slot: string; status: string; leaseUntil: number | null }>(
    `SELECT slot, status, lease_until AS leaseUntil FROM runs
     ORDER BY started_at DESC, slot DESC LIMIT 1`,
  );
  if (latest === null || typeof slot !== "string" || latest.slot !== slot) {
    return { kind: "unknown" };
  }
  if (latest.leaseUntil !== null && Number(latest.leaseUntil) >= now) return { kind: "running" };
  const failed = await database.first<{ n: number }>(
    "SELECT COUNT(*) AS n FROM scan_results WHERE slot = ? AND ok = 0",
    slot,
  );
  const groups = Number(failed?.n ?? 0);
  if (groups === 0 && latest.status === "done") return { kind: "nothing" };

  const limit = (await peekSettings(db)).deskSlotRetriesPerHour;
  const since = now - HOUR;
  const detail = JSON.stringify({ slot, groups });
  const written = await database.first(AUDIT, editor.id, editor.method, detail, now, since, limit);
  if (written === null) {
    // The oldest retry of the last `limit` leaves the window first.
    const rows = await database.all<{ at: number }>(
      `SELECT at FROM desk_audit WHERE action = 'retry_slot' AND at > ?
       ORDER BY at DESC LIMIT ?`,
      since,
      limit,
    );
    const oldest = rows.at(-1)?.at;
    return { kind: "limited", until: (oldest === undefined ? now : Number(oldest)) + HOUR };
  }
  ports.retry(slot, editor.id);
  return { kind: "started", groups };
}
