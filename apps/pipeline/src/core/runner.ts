/**
 * The step runner (ADR 0018, #171). One run is a list of steps executed in
 * order for one slot. The same code runs locally and on Cloudflare; there is
 * no Workflows engine underneath.
 *
 * - A slot runs once. A run that is done or failed is never started again
 *   by a tick. The one exception is an editor's explicit retry from the desk
 *   (#453, `retry.ts`): `reopenSlot` sets the run back to running and
 *   forgets the steps it names, so the next `runSlot` runs them again.
 * - A run holds a lease (`runs.lease_until`) while it executes and renews it
 *   after each step, so a second tick cannot run the same slot meanwhile.
 * - Each step's result is written to `run_steps`. A run that stopped halfway
 *   (process killed, Worker evicted) resumes after the last finished step
 *   once its lease has expired, without repeating finished steps.
 * - A failing step is retried up to `maxAttempts` times, then the step and
 *   the run are marked failed and later steps do not run.
 * - When the database can tell (`rowsWritten`, D1 only), the rows a step
 *   wrote over all its attempts are recorded with it (`run_steps.rows_written`,
 *   #449), and the rows the whole run wrote, the runner's own records
 *   included, with the run (`runs.rows_written`), so a change to the writes
 *   can be checked against numbers. Neither sees a write the backend
 *   reports no count for (D1's `raw()`, which drizzle's `RETURNING` uses:
 *   opening and claiming the run), nor the final status update itself.
 *
 * Steps pass ids and counts, never fetched text (invariant 6). The runner
 * stores a failed step's error message cut short, so a step must not put
 * fetched text into the errors it throws.
 */
import { type Db, runSteps, runs } from "@bd/db";
import { and, eq, inArray, isNull, lt, notInArray, or, sql } from "drizzle-orm";

export interface StepContext {
  slot: string;
  db: Db;
  now(): number;
  /** Results of the steps that finished before this one, by step name. */
  outputs: ReadonlyMap<string, unknown>;
}

export interface Step {
  name: string;
  /** Must return a JSON-serialisable value (or nothing). */
  run(ctx: StepContext): Promise<unknown>;
}

export interface RunnerOptions {
  maxAttempts: number;
  leaseMs: number;
  /**
   * Rows written so far through the run's database handle, as the backend
   * bills them (the Database port's `rowsWritten`). Absent when it cannot
   * tell; the steps' `rows_written` is then null.
   */
  rowsWritten?: () => number;
}

export type RunOutcome =
  | { status: "done"; resumed: boolean }
  | { status: "failed"; resumed: boolean; step: string; error: string }
  /** Another runner holds the lease. */
  | { status: "busy" }
  /** The slot already finished (done or failed) earlier. */
  | { status: "finished"; runStatus: "done" | "failed" };

const MAX_ERROR = 200;

/** Error class and message only, cut short: no stack, no fetched text. */
function describe(err: unknown): string {
  const text = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  return text.length > MAX_ERROR ? `${text.slice(0, MAX_ERROR - 1)}…` : text;
}

/** Take the lease if the run is still running and nobody holds it. */
async function claim(db: Db, slot: string, nowMs: number, leaseMs: number): Promise<boolean> {
  const claimed = await db
    .update(runs)
    .set({ leaseUntil: nowMs + leaseMs })
    .where(
      and(
        eq(runs.slot, slot),
        eq(runs.status, "running"),
        or(isNull(runs.leaseUntil), lt(runs.leaseUntil, nowMs)),
      ),
    )
    .returning({ slot: runs.slot });
  return claimed.length === 1;
}

async function finish(
  db: Db,
  slot: string,
  status: "done" | "failed",
  nowMs: number,
  rowsWritten: number | null,
) {
  await db
    .update(runs)
    .set({ status, finishedAt: nowMs, leaseUntil: null, rowsWritten })
    .where(eq(runs.slot, slot));
}

export async function runSlot(
  db: Db,
  now: () => number,
  slot: string,
  steps: readonly Step[],
  options: RunnerOptions,
): Promise<RunOutcome> {
  const runBefore = options.rowsWritten?.();
  const runWritten = () => {
    const after = options.rowsWritten?.();
    return runBefore === undefined || after === undefined ? null : after - runBefore;
  };
  const started = now();
  const opened = await db
    .insert(runs)
    .values({ slot, status: "running", startedAt: started })
    .onConflictDoNothing({ target: runs.slot })
    .returning({ slot: runs.slot });
  const resumed = opened.length === 0;

  if (resumed) {
    const row = await db
      .select({ status: runs.status })
      .from(runs)
      .where(eq(runs.slot, slot))
      .get();
    if (row && row.status !== "running") return { status: "finished", runStatus: row.status };
  }
  if (!(await claim(db, slot, now(), options.leaseMs))) return { status: "busy" };

  const done = await db
    .select({ step: runSteps.step, output: runSteps.output })
    .from(runSteps)
    .where(and(eq(runSteps.slot, slot), eq(runSteps.status, "done")));
  const outputs = new Map<string, unknown>(
    done.map((d) => [d.step, d.output === null ? null : JSON.parse(d.output)]),
  );

  for (const step of steps) {
    if (outputs.has(step.name)) continue;
    let lastError = "";
    let output: unknown = null;
    let json: string | null = null;
    let attempts = 0;
    const writtenBefore = options.rowsWritten?.();
    while (json === null && attempts < options.maxAttempts) {
      attempts++;
      try {
        output = (await step.run({ slot, db, now, outputs })) ?? null;
        // Inside the try: an output that cannot be stored is a failed attempt.
        json = JSON.stringify(output);
      } catch (err) {
        lastError = describe(err);
      }
    }
    const ok = json !== null;
    const writtenAfter = options.rowsWritten?.();
    const record = {
      slot,
      step: step.name,
      status: ok ? ("done" as const) : ("failed" as const),
      attempts,
      output: json,
      error: ok ? null : lastError,
      rowsWritten:
        writtenBefore === undefined || writtenAfter === undefined
          ? null
          : writtenAfter - writtenBefore,
      finishedAt: now(),
    };
    await db
      .insert(runSteps)
      .values(record)
      .onConflictDoUpdate({ target: [runSteps.slot, runSteps.step], set: record });
    if (!ok) {
      await finish(db, slot, "failed", now(), runWritten());
      return { status: "failed", resumed, step: step.name, error: lastError };
    }
    outputs.set(step.name, output);
    // Renew the lease so a long run is not taken over between steps.
    await db
      .update(runs)
      .set({ leaseUntil: now() + options.leaseMs })
      .where(eq(runs.slot, slot));
  }

  await finish(db, slot, "done", now(), runWritten());
  return { status: "done", resumed };
}

export interface Reopen {
  /** The editor's id, kept on the run as the latest retry's. */
  by: string;
  /** Steps whose done rows are kept; every other step of the slot runs again. */
  keep: readonly string[];
}

/**
 * Opens a done or failed run again for a retry from the desk (#453), and
 * takes its lease. A running run whose lease has lapsed (its runner was
 * stopped) is taken the same way. False, and nothing written, when the slot
 * has no run or a runner holds its lease. It counts the retry on
 * the run (`retries`, `retried_at`, `retried_by`) and removes the slot's
 * step rows except the done rows of `keep`, so `runSlot` runs the rest
 * again once the caller releases the lease (`releaseSlot`).
 */
export async function reopenSlot(
  db: Db,
  slot: string,
  nowMs: number,
  leaseMs: number,
  reopen: Reopen,
): Promise<boolean> {
  const opened = await db
    .update(runs)
    .set({
      status: "running",
      finishedAt: null,
      leaseUntil: nowMs + leaseMs,
      retries: sql`${runs.retries} + 1`,
      retriedAt: nowMs,
      retriedBy: reopen.by,
    })
    .where(
      and(
        eq(runs.slot, slot),
        inArray(runs.status, ["done", "failed", "running"]),
        or(isNull(runs.leaseUntil), lt(runs.leaseUntil, nowMs)),
      ),
    )
    .returning({ slot: runs.slot });
  if (opened.length !== 1) return false;
  const keep = [...reopen.keep];
  await db
    .delete(runSteps)
    .where(
      and(
        eq(runSteps.slot, slot),
        keep.length === 0
          ? sql`1 = 1`
          : or(notInArray(runSteps.step, keep), eq(runSteps.status, "failed")),
      ),
    );
  return true;
}

/** Gives up a lease `reopenSlot` took, so `runSlot` can claim the run. */
export async function releaseSlot(db: Db, slot: string): Promise<void> {
  await db.update(runs).set({ leaseUntil: null }).where(eq(runs.slot, slot));
}
