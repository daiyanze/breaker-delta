// Criterion: "Heights and states recompute correctly afterwards."
//
// Real surface: the pipeline's own first run on the recorded fixtures (fake
// model), then the desk's corrections, through `harness.mjs recount`:
// 1. Merge two echo topics, each under the wave threshold, whose echoes
//    together come from enough groups: the survivor holds every echo and is
//    now a wave.
// 2. Split one echo out of a wave into a new topic.
// 3. Reassign one echo from an echo topic to a wave.
// After each action, before any further run, every stored point of the
// run's slot (state, height, rank, source and echo counts) and every
// topic's state and dates must equal what the compute step (every number
// from `@bd/core`) gives when run again on a copy of the database: the
// correction recounted, and recounted the way a run would.
import { finish, scenario } from "./scenario.mjs";

const { steps, states } = scenario("recount");
const failures = [];
for (const step of steps) {
  if (!step.moved)
    failures.push(`${step.action} (${step.detail}) did not move the echoes: ${step.movedNote}`);
  if (step.differences.length > 0) {
    failures.push(
      `after ${step.action} (${step.detail}) the stored numbers differ from a recount: ${step.differences.slice(0, 6).join("; ")}${step.differences.length > 6 ? `; and ${step.differences.length - 6} more` : ""}`,
    );
  }
}
const merge = steps.find((s) => s.action === "merge");
if (merge?.liveId && states[merge.liveId] !== "up") {
  failures.push(
    `the merged topic ${merge.liveId} crosses the threshold but its state is ${states[merge.liveId]}`,
  );
}
finish(
  failures,
  `after a merge that made a wave, a split and a reassign, every point of the slot and every topic's state matched the compute step run again (${steps.map((s) => s.action).join(", ")})`,
  "heights and states are not recomputed correctly after a correction",
);
