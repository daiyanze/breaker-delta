/**
 * Retrying a slot from the desk (#453): repairs the latest slot without
 * waiting for the next slot.
 *
 * 1. **Asked.** The desk marks the latest run (`desk-retry.ts`): it counts
 *    the retry and sets `retried_at`, which makes the retry pending
 *    (`RETRY_PENDING`). Nothing runs in the desk's call.
 * 2. **Run.** `tick` runs a pending retry of the latest run before anything
 *    else (`app.ts`): on Cloudflare at the next cron tick, within the
 *    scheduled handler's limits rather than a request's; locally at once,
 *    since the desk starts a tick. `continueRetry` takes the lease, so a
 *    retry never runs alongside another runner of the slot, and a tick does
 *    not start the next slot while a retry of the latest one holds it.
 * 3. **Fetch what was missed.** When the slot's scan finished and has not
 *    been completed in this retry, the groups it missed are fetched again
 *    (`rescanMissing`) and the scan row's output is rewritten with the
 *    groups that now answered, so ingest reads them. Groups that answered
 *    are not fetched again. When the scan never finished, it runs whole.
 * 4. **Run the rest.** Every step after scan runs again. Each step writes
 *    the same rows when run again for its slot (the steps' own docs), and
 *    content stays append-only (invariant 4): a committed summary is not
 *    rewritten.
 *
 * The run's status does not change while it runs, so the site keeps a done
 * slot; a retry cut off midway resumes at the next tick from the step it
 * stopped at. Fetched text stays in blobs (invariant 6): this passes group
 * ids and counts only.
 */
import { type Db, runSteps, runs } from "@bd/db";
import { and, desc, eq } from "drizzle-orm";
import {
  continueRetry,
  RETRY_PENDING,
  type RetryOutcome,
  type RunnerOptions,
  type Step,
} from "./runner.ts";
import { rescanMissing, type ScanDeps, type ScanOutput, scanOutputFromRows } from "./scan.ts";

export type RetryResult =
  | (Exclude<RetryOutcome, { status: "refused" }> & {
      slot: string;
      /** Groups fetched again, and those of them that now answered. */
      tried: string[];
      recovered: string[];
    })
  | { status: "refused" };

/** The latest run's slot when a retry of it is pending, else null. */
export async function pendingRetry(db: Db): Promise<string | null> {
  const latest = await db
    .select({ slot: runs.slot, pending: RETRY_PENDING })
    .from(runs)
    .orderBy(desc(runs.startedAt), desc(runs.slot))
    .limit(1)
    .get();
  return latest && Number(latest.pending) === 1 ? latest.slot : null;
}

/** Runs the pending retry of `slot` from where it stopped (`continueRetry`). */
export async function runRetry(
  db: Db,
  now: () => number,
  slot: string,
  scan: ScanDeps,
  steps: readonly Step[],
  options: RunnerOptions,
): Promise<RetryResult> {
  let tried: string[] = [];
  let recovered: string[] = [];
  const outcome = await continueRetry(db, now, slot, steps, options, async (since, outputs) => {
    if (outputs.has("scan")) return;
    const where = and(
      eq(runSteps.slot, slot),
      eq(runSteps.step, "scan"),
      eq(runSteps.status, "done"),
    );
    const row = await db.select({ output: runSteps.output }).from(runSteps).where(where).get();
    if (!row?.output) return; // The scan never finished: it runs whole.
    const before = JSON.parse(row.output) as ScanOutput;
    try {
      const rescan = await rescanMissing(scan, db, slot, now(), before);
      const output = JSON.stringify(rescan.output);
      await db
        .update(runSteps)
        .set({ output, finishedAt: Math.max(now(), since) })
        .where(where);
      tried = rescan.tried;
      recovered = rescan.recovered;
      outputs.set("scan", rescan.output);
    } catch (err) {
      // A rescan that cannot finish (storage, the database) must not hold
      // every tick. The later steps run on the scan as its rows now stand:
      // a group whose row was written as answered goes to ingest, the rest
      // stay missing for the next retry. If even that read fails, the throw
      // leaves the lease to lapse and a later tick resumes the retry.
      console.warn(`retry ${slot}: scan not completed (${(err as Error)?.name ?? "error"})`);
      outputs.set("scan", await scanOutputFromRows(db, slot, before));
    }
  });
  if (outcome.status === "refused") return outcome;
  return { ...outcome, slot, tried, recovered };
}
