/**
 * Retrying a slot from the desk (#453): repairs one slot at once instead of
 * waiting for the next tick.
 *
 * 1. **Reopen.** `reopenSlot` sets the run back to running under its lease,
 *    counts the retry on it (by whom, when) and forgets every step row but
 *    the done rows of `sources` and `scan`. A slot whose run holds its lease
 *    (a tick or another retry is running it) is refused, so a retry never
 *    runs alongside the scheduled run of the same slot.
 * 2. **Fetch what was missed.** When the slot's scan finished, the groups it
 *    missed are fetched again (`rescanMissing`) and the scan
 *    row's output is rewritten with the groups that now answered, so ingest
 *    reads them. Groups that succeeded are not fetched again. When the scan
 *    did not finish, the runner runs it whole.
 * 3. **Run the rest.** The lease is released and `runSlot` runs every step
 *    after scan again. Each step writes the same rows when run again for
 *    its slot (the steps' own docs), and content stays append-only
 *    (invariant 4): a committed summary is not rewritten. A tick that takes
 *    the run between the release and the claim runs the same steps, and the
 *    retry answers `busy`.
 *
 * The desk's guards (one slot, the latest; the hourly limit; the audit row)
 * are `desk-retry.ts`. Fetched text stays in blobs (invariant 6): this
 * passes group ids and counts only.
 */
import { type Db, runSteps } from "@bd/db";
import { and, eq } from "drizzle-orm";
import { type RunnerOptions, releaseSlot, reopenSlot, runSlot, type Step } from "./runner.ts";
import { rescanMissing, type ScanDeps, type ScanOutput } from "./scan.ts";

/** Steps a retry keeps: what ran before scan, and scan, which `rescanMissing` completes. */
export const RETRY_KEEPS = ["sources", "scan"] as const;

export type RetryResult =
  | {
      status: "done" | "failed" | "busy";
      /** Groups fetched again, and those of them that now answered. */
      tried: string[];
      recovered: string[];
    }
  /** The slot has no run, or a runner holds its lease. Nothing was written. */
  | { status: "refused" };

export async function retrySlot(
  db: Db,
  now: () => number,
  slot: string,
  by: string,
  scan: ScanDeps,
  steps: readonly Step[],
  options: RunnerOptions,
): Promise<RetryResult> {
  if (!(await reopenSlot(db, slot, now(), options.leaseMs, { by, keep: RETRY_KEEPS }))) {
    return { status: "refused" };
  }
  let tried: string[] = [];
  let recovered: string[] = [];
  try {
    const where = and(eq(runSteps.slot, slot), eq(runSteps.step, "scan"));
    const row = await db.select({ output: runSteps.output }).from(runSteps).where(where).get();
    if (row?.output) {
      const rescan = await rescanMissing(
        scan,
        db,
        slot,
        now(),
        JSON.parse(row.output) as ScanOutput,
      );
      tried = rescan.tried;
      recovered = rescan.recovered;
      await db
        .update(runSteps)
        .set({ output: JSON.stringify(rescan.output), finishedAt: now() })
        .where(where);
    }
  } finally {
    // Whatever the fetch did, the run goes on: the rest runs on what the scan has.
    await releaseSlot(db, slot);
  }
  const outcome = await runSlot(db, now, slot, steps, options);
  if (outcome.status === "finished") return { status: "busy", tried, recovered };
  return { status: outcome.status, tried, recovered };
}
