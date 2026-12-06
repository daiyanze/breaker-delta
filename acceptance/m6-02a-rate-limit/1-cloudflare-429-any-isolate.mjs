// Criterion: "On Cloudflare, requests to /api/v1 and /search past the limit get a 429 whichever isolate serves them."
//
// Runs with Node from the root of the repository. The proof needs Bun (it
// loads the app's TypeScript and `bun:sqlite`), so it runs the helper
// cloudflare-check.mjs with `bun` and passes on its output and exit code. What the
// helper proves is described at its top.
import { spawnSync } from "node:child_process";

const run = spawnSync("bun", ["acceptance/m6-02a-rate-limit/cloudflare-check.mjs"], {
  cwd: process.cwd(),
  stdio: "inherit",
});
if (run.error) {
  console.error(`FAIL: could not run bun: ${run.error.message}`);
  process.exit(1);
}
process.exit(run.status ?? 1);
