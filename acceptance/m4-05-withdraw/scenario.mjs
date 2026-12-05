// Helper (not a check): runs `withdraw.ts` under Bun and returns its JSON,
// or exits 1 with the reason when the withdrawal could not be done.
import { spawnSync } from "node:child_process";

export function withdrawal() {
  const run = spawnSync("bun", ["acceptance/m4-05-withdraw/withdraw.ts"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 240_000,
  });
  const last = (run.stdout ?? "").trim().split("\n").pop();
  let result;
  try {
    result = JSON.parse(last);
  } catch {
    console.error(`FAIL: the withdrawal scenario did not complete:\n${run.stderr}${run.stdout}`);
    process.exit(1);
  }
  if (result.error) {
    console.error(`FAIL: ${result.error}`);
    process.exit(1);
  }
  return result;
}

export function finish(failures, proved, headline) {
  if (failures.length > 0) {
    console.error(`FAIL: ${headline}:\n- ${failures.join("\n- ")}`);
    process.exit(1);
  }
  console.log(`PASS: ${proved}`);
}
