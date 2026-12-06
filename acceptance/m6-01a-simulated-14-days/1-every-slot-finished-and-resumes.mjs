// Criterion: "Every slot of the 14 simulated days has a finished run; a run
// stopped midway resumes from `run_steps`."
//
// Real surface: the entry point (sim.mjs) on a fresh temporary data folder.
// 1. The simulation is stopped right after the `compute` step of its 31st
//    slot. The content database then holds 30 done runs and one run still
//    `running`, whose recorded steps are exactly those up to `compute`.
//    Those step rows are marked (attempts set to 99) so a repeat would show:
//    the runner overwrites a step's row when it runs it again.
// 2. The same command again, without the stop, must resume and finish.
//    Read back: at least 14 days of slots at the run interval, contiguous,
//    every run `done` with every step done (more than 14 days is allowed:
//    a 14-day review can only come due after day 14, see COVERAGE.md); the stopped run's first steps still carry
//    the mark (not run again) and its later steps were run.
import {
  DAY_MS,
  DAYS,
  describeError,
  fail,
  openDb,
  pass,
  runInterval,
  simulate,
  slotMs,
  stepNames,
  tail,
  tempDir,
} from "./sim.mjs";

const STOP_STEP = "compute";
const STOP_SLOT = 30;
const MARK = 99;

const tmp = tempDir("bd-m6-01a-resume-");
let failure = null;
let proved = null;
try {
  const dataDir = tmp.dir;
  const file = `${dataDir}/content.db`;
  const steps = await stepNames();
  const upTo = steps.slice(0, steps.indexOf(STOP_STEP) + 1);

  const first = await simulate([
    "--data-dir",
    dataDir,
    "--stop-after",
    STOP_STEP,
    "--stop-slot",
    String(STOP_SLOT),
  ]);
  let db = await openDb(file, { readonly: false });
  const runsAfterStop = db.query("SELECT slot, status FROM runs ORDER BY slot").all();
  const stopped = runsAfterStop[STOP_SLOT];
  const stoppedSteps = stopped
    ? db.query("SELECT step, status FROM run_steps WHERE slot = ? ORDER BY rowid").all(stopped.slot)
    : [];
  if (
    runsAfterStop.length !== STOP_SLOT + 1 ||
    runsAfterStop.slice(0, STOP_SLOT).some((r) => r.status !== "done") ||
    stopped.status !== "running"
  ) {
    failure = `stopped after ${STOP_STEP} in slot ${STOP_SLOT} (exit ${first.code}), the database should hold ${STOP_SLOT} done runs and one running; it holds ${JSON.stringify(runsAfterStop.slice(-3))} (${runsAfterStop.length} runs)\n${tail(first.output)}`;
  } else if (
    stoppedSteps.map((s) => s.step).join(",") !== upTo.join(",") ||
    stoppedSteps.some((s) => s.status !== "done")
  ) {
    failure = `the stopped run's recorded steps are ${JSON.stringify(stoppedSteps)}, not ${upTo.join(",")} done`;
  } else {
    db.query("UPDATE run_steps SET attempts = ? WHERE slot = ?").run(MARK, stopped.slot);
    db.close();

    const second = await simulate(["--data-dir", dataDir]);
    db = await openDb(file);
    const interval = await runInterval(db);
    const expected = (DAYS * DAY_MS) / (interval * 60_000);
    const runs = db.query("SELECT slot, status FROM runs ORDER BY slot").all();
    const notDone = runs.filter((r) => r.status !== "done");
    const gaps = runs
      .slice(1)
      .filter((r, i) => slotMs(r.slot) - slotMs(runs[i].slot) !== interval * 60_000)
      .map((r) => r.slot);
    const stepRows = db.query("SELECT slot, step, status, attempts FROM run_steps").all();
    const bySlot = new Map();
    for (const s of stepRows) {
      if (s.status === "done") bySlot.set(s.slot, [...(bySlot.get(s.slot) ?? []), s.step]);
    }
    const partial = runs.filter((r) => (bySlot.get(r.slot) ?? []).length !== steps.length);
    const resumedRows = stepRows.filter((s) => s.slot === stopped.slot);
    const repeated = resumedRows.filter((s) => upTo.includes(s.step) && s.attempts !== MARK);
    const later = resumedRows.filter((s) => !upTo.includes(s.step) && s.status === "done");
    db.close();
    if (second.code !== 0) {
      failure = `the resumed simulation exited ${second.code ?? second.signal}\n${tail(second.output)}`;
    } else if (runs.length < expected || notDone.length > 0 || gaps.length > 0) {
      failure = `expected at least ${expected} contiguous done runs (${DAYS} days at ${interval} min); found ${runs.length} runs, ${notDone.length} not done (${JSON.stringify(notDone.slice(0, 3))}), gaps before ${JSON.stringify(gaps.slice(0, 3))}`;
    } else if (partial.length > 0) {
      failure = `${partial.length} done runs lack some of the ${steps.length} steps, e.g. ${partial[0].slot}`;
    } else if (repeated.length > 0) {
      failure = `the stopped run repeated finished steps on resume: ${repeated.map((s) => s.step).join(", ")}`;
    } else if (later.length !== steps.length - upTo.length) {
      failure = `the stopped run did not finish its remaining steps on resume (${later.length} of ${steps.length - upTo.length})`;
    } else {
      proved = `${runs.length} contiguous slots (${runs[0].slot}..${runs.at(-1).slot}, ${DAYS} days at ${interval} min) each have a done run with all ${steps.length} steps; slot ${stopped.slot}, stopped after ${STOP_STEP}, resumed without repeating ${upTo.length} finished steps (${(second.ms / 1000).toFixed(0)} s)`;
    }
  }
} catch (err) {
  failure = describeError(err);
} finally {
  tmp.done();
}
if (failure !== null) fail(failure);
pass(proved);
