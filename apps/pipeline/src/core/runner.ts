/**
 * The step runner (ADR 0018, #171). One run is a list of steps executed in
 * order for one slot. The same code runs locally and on Cloudflare; there is
 * no Workflows engine underneath.
 *
 * - A slot runs once. A run that is done or failed is never started again
 *   by a tick. The one exception is an editor's explicit retry from the desk
 *   (#453, `retry.ts`): the desk marks the run (`runs.retried_at`), and
 *   `continueRetry` runs its later steps again under the same lease, without
 *   changing the run's status while it does, so readers that take done runs
 *   keep the slot. A retry cut off midway resumes the same way.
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
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";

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
  const written = counter(options);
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

  const failed = await execute(db, now, slot, steps, options, outputs);
  if (failed) {
    await finish(db, slot, "failed", now(), written());
    return { status: "failed", resumed, ...failed };
  }
  await finish(db, slot, "done", now(), written());
  return { status: "done", resumed };
}

/** Rows written since this was called, or null when the database cannot tell. */
function counter(options: RunnerOptions): () => number | null {
  const before = options.rowsWritten?.();
  return () => {
    const after = options.rowsWritten?.();
    return before === undefined || after === undefined ? null : after - before;
  };
}

/**
 * Runs each step that has no entry in `outputs`, in order, recording each in
 * `run_steps` and renewing the lease after it. Stops at the first step that
 * fails all its attempts and returns it; null when every step finished.
 */
async function execute(
  db: Db,
  now: () => number,
  slot: string,
  steps: readonly Step[],
  options: RunnerOptions,
  outputs: Map<string, unknown>,
): Promise<{ step: string; error: string } | null> {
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
    if (!ok) return { step: step.name, error: lastError };
    outputs.set(step.name, output);
    // Renew the lease so a long run is not taken over between steps.
    await db
      .update(runs)
      .set({ leaseUntil: now() + options.leaseMs })
      .where(eq(runs.slot, slot));
  }
  return null;
}

/**
 * A retry the desk asked for (#453) and that has not finished: `retried_at`
 * is set and later than `finished_at` (or the run never finished). In SQL,
 * over `runs`.
 */
export const RETRY_PENDING = sql`(${runs.retriedAt} IS NOT NULL AND (${runs.finishedAt} IS NULL OR ${runs.finishedAt} < ${runs.retriedAt}))`;

/** Steps a retry keeps from the slot's first attempt: what runs before scan. */
export const RETRY_KEEPS: readonly string[] = ["sources"];

export type RetryOutcome =
  | { status: "done"; since: number }
  | { status: "failed"; since: number; step: string; error: string }
  /** No pending retry on the slot, or a runner holds its lease. Nothing ran. */
  | { status: "refused" };

/**
 * Runs `slot`'s pending retry (#453) to its end, from where it stopped: it
 * takes the lease, then counts as done in this retry only the done rows of
 * `RETRY_KEEPS` and the rows finished since the retry was asked for
 * (`retried_at`); every other step runs again. `prepare` runs first, under
 * the lease, with those outputs (`retry.ts` completes the scan there).
 *
 * The run's status does not change while it runs, so a done slot stays on
 * the site. At the end `finished_at` is set, which ends the retry: done when
 * every step finished; when one failed, the run keeps a done status it had
 * (its first attempt's content stays published) and the failed step's row
 * says why; a run that was not done becomes failed.
 */
export async function continueRetry(
  db: Db,
  now: () => number,
  slot: string,
  steps: readonly Step[],
  options: RunnerOptions,
  prepare: (since: number, outputs: Map<string, unknown>) => Promise<void> = async () => {},
): Promise<RetryOutcome> {
  const written = counter(options);
  const t = now();
  const claimed = await db
    .update(runs)
    .set({ leaseUntil: t + options.leaseMs })
    .where(
      and(eq(runs.slot, slot), RETRY_PENDING, or(isNull(runs.leaseUntil), lt(runs.leaseUntil, t))),
    )
    .returning({ status: runs.status, since: runs.retriedAt });
  const run = claimed[0];
  if (!run || run.since === null) return { status: "refused" };
  const since = run.since;

  const done = await db
    .select({ step: runSteps.step, output: runSteps.output, finishedAt: runSteps.finishedAt })
    .from(runSteps)
    .where(and(eq(runSteps.slot, slot), eq(runSteps.status, "done")));
  const outputs = new Map<string, unknown>(
    done
      .filter((d) => RETRY_KEEPS.includes(d.step) || d.finishedAt >= since)
      .map((d) => [d.step, d.output === null ? null : JSON.parse(d.output)]),
  );
  // A throw here (the database, not a step) leaves the lease to lapse; a
  // later tick resumes the retry.
  await prepare(since, outputs);
  const failed = await execute(db, now, slot, steps, options, outputs);
  const status = failed && run.status !== "done" ? "failed" : "done";
  await finish(db, slot, status, now(), written());
  return failed ? { status: "failed", since, ...failed } : { status: "done", since };
}
