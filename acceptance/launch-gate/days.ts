/**
 * Gate condition 1: 14 consecutive days on schedule, verified by the
 * simulated 14-day run (owner's decision, 2026-12-06).
 *
 * Runs `scripts/simulate.ts` in a temporary folder, reads the runs back from
 * the content database it wrote, and measures the longest stretch of
 * scheduled slots in a row with no slot missing and every run finished. Then
 * it reads the gate record (`docs/launch/gate.md`): its entry for this
 * condition must give it as met, say it was the simulated run, and carry the
 * number of runs that stretch has, as measured here.
 */
import { check, entry, fail, longestOnSchedule, RECORD, requireIn, simulated } from "./gate.ts";

await check(async () => {
  const sim = simulated();
  const { days, runs } = longestOnSchedule(sim);
  if (days < 14) {
    fail(
      `the simulated run has only ${days.toFixed(2)} consecutive days on schedule (${runs} runs)`,
    );
  }
  const found = entry("14 consecutive days on schedule", [
    /\b14\b|fourteen/i,
    /consecutive|schedule/i,
  ]);
  requireIn(found, "14 consecutive days does not say it was the simulated run", [/simulat/i]);
  requireIn(found, `14 consecutive days does not carry the ${runs} runs measured`, [
    new RegExp(`(^|[^\\d,])${runs}([^\\d,]|$)`),
  ]);
  return `PASS: the simulated run has ${runs} runs in a row on its ${sim.intervalMinutes}-minute schedule, all finished (${days.toFixed(2)} days), and ${RECORD} records 14 consecutive days as met with that count`;
});
