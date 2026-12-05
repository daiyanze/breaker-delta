// Criterion: "A disabled group is not fetched on the next run."
//
// Real surface: the pipeline's own run (`tick()`, every step, the launch
// groups and adapters, the recorded fixtures, the fake model), on a fresh
// database, through `two-runs.mjs`:
// 1. The first run fetches a group that is due every run.
// 2. That group is switched off in the stored switch, `source_groups.enabled`.
// 3. The next run, an hour later, must ask for none of that group's URLs and
//    write no `scan_results` row for it, while it still fetches the other
//    every-run groups (so the run really scanned).
// Nothing real is fetched and nothing is left behind.
import { spawnSync } from "node:child_process";

const failures = [];
const run = spawnSync("bun", ["acceptance/m4-03-sources/two-runs.mjs"], {
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
});
if (run.status !== 0) {
  console.error(`FAIL: the two runs did not complete:\n${run.stderr}`);
  process.exit(1);
}
const result = JSON.parse(run.stdout.trim().split("\n").pop());
if (result.error) {
  console.error(`FAIL: ${result.error}`);
  process.exit(1);
}
const { off, control, offUrls, first, second, fetched } = result;

if (!first.started || first.status !== "done") {
  failures.push(`the first run did not finish: ${JSON.stringify(first.reason ?? first.status)}`);
}
if (!second.started || second.slot === first.slot) {
  failures.push(`no next run took place (slot ${second.slot}): ${second.reason ?? ""}`);
}
const asked = fetched.filter((url) => offUrls.includes(url));
if (asked.length > 0) {
  failures.push(
    `the next run fetched ${asked.length} of the ${offUrls.length} URLs of the disabled group ${off}`,
  );
}
const offRow = second.rows.find((r) => r.id === off);
if (offRow) {
  failures.push(
    `the next run wrote a scan_results row for the disabled group ${off} (ok = ${offRow.ok})`,
  );
}
const scanned = second.rows.filter((r) => r.ok && control.includes(r.id));
if (scanned.length === 0) {
  failures.push("the next run fetched none of the groups still enabled, so it proves nothing");
}

if (failures.length > 0) {
  console.error(
    `FAIL: a disabled group is still fetched on the next run:\n- ${failures.join("\n- ")}`,
  );
  process.exit(1);
}
console.log(
  `PASS: after ${off} was switched off, the next run (${second.slot}) fetched none of its ${offUrls.length} URLs and wrote no scan row for it, while it fetched ${scanned.length} enabled groups`,
);
