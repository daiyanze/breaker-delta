// Criterion: "After a run the board reflects new data within one minute."
// Runs one real local run (fixture sources, fake model) with the real local
// site as the pipeline's site port, the board requested from the site over
// HTTP before the run (see run.ts). Passes only when:
// - the run finishes `done`;
// - the site is purged once the run has written the board (step 4, compute:
//   `wave_points` rows for the run's slot exist) and before the run goes on
//   to the slow model work (enrich, summarize, validate, commit not done),
//   within 60 s of compute finishing, and that purge drops the cached board
//   (the site reports at least one cached entry dropped);
// - the site is purged again once the run has reached commit (step 10:
//   validate done), and that purge too drops the board cached since.
// Today the site caches nothing (every purge drops 0) and the only purge is
// the publish step's, after commit.
import { runHelper } from "./bun-json.mjs";

const SLOW = ["enrich", "summarize", "validate", "commit"];
const result = await runHelper("run.ts");
const failures = [];

if (result.status !== "done") failures.push(`the run ended ${result.status}, not done`);
if (result.boardStatus !== 200)
  failures.push(`GET / answered ${result.boardStatus} before the run`);

const describe = (p) =>
  `{done: ${p.stepsDone.join(",") || "none"}; wave_points: ${p.wavePoints}; dropped: ${p.purged}${p.error ? `; error: ${p.error}` : ""}}`;
const all = result.purges.map(describe).join(" ") || "none";

const afterBoard = result.purges.findIndex(
  (p) => p.wavePoints > 0 && !SLOW.some((s) => p.stepsDone.includes(s)),
);
const board = result.purges[afterBoard];
if (!board) {
  failures.push(
    `no purge once compute wrote the board and before enrich/summarize; purges seen: ${all}`,
  );
} else {
  if (!(board.purged >= 1)) {
    failures.push(`the purge after compute dropped ${board.purged} cached entries, not the board`);
  }
  if (board.computeFinishedAt !== null && board.at - board.computeFinishedAt > 60_000) {
    failures.push(`the purge came ${board.at - board.computeFinishedAt} ms after compute finished`);
  }
}

const afterCommit = result.purges.find(
  (p, i) => i > afterBoard && p.stepsDone.includes("validate"),
);
if (!afterCommit) {
  failures.push(
    `no purge once the run reached commit (after the board purge); purges seen: ${all}`,
  );
} else if (!(afterCommit.purged >= 1)) {
  failures.push(
    `the purge after commit dropped ${afterCommit.purged} cached entries, not the board`,
  );
}

if (failures.length > 0) {
  console.error(`FAIL: ${failures.join(" | ")}`);
  process.exit(1);
}
console.log(
  `PASS: one local run purged the site's cached board right after compute wrote it (${board.at - (board.computeFinishedAt ?? board.at)} ms, ${board.purged} dropped) and again after commit (${afterCommit.purged} dropped)`,
);
