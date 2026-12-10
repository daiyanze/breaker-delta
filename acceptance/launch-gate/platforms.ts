/**
 * Gate condition 3: local mode on three platforms (#92).
 *
 * The real proof is the `quickstart` workflow on GitHub-hosted runners,
 * which a check without network cannot run. This reads what stands in for
 * it: the workflow runs on Linux, macOS and Windows runners
 * (`.github/workflows/quickstart.yml`), `docs/spikes/m5-platforms.md`
 * records a pass on each with its run, and the gate record's entry for this
 * condition gives it as met and points at that result (the spike page,
 * #92, or the run's address).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { check, entry, fail, RECORD, ROOT, requireIn } from "./gate.ts";

await check(async () => {
  const workflow = readFileSync(join(ROOT, ".github/workflows/quickstart.yml"), "utf8");
  for (const os of ["ubuntu-latest", "macos-latest", "windows-latest"]) {
    if (!workflow.includes(os)) fail(`quickstart.yml does not run on ${os}`);
  }
  const spike = readFileSync(join(ROOT, "docs/spikes/m5-platforms.md"), "utf8");
  for (const os of ["Linux", "macOS", "Windows"]) {
    const row = spike.split("\n").find((l) => l.startsWith(`| ${os} `));
    if (!row || !/\|\s*pass\s*\|\s*$/.test(row)) fail(`m5-platforms.md records no pass on ${os}`);
  }
  if (!/actions\/runs\/\d+/.test(spike)) fail("m5-platforms.md names no workflow run");
  const found = entry("local mode on three platforms", [
    /local mode|quickstart/i,
    /three platforms|three|Linux/i,
  ]);
  requireIn(found, "local mode on three platforms does not point at its result", [
    /m5-platforms|#92\b|actions\/runs\/\d+/,
  ]);
  return `PASS: the quickstart workflow runs on Linux, macOS and Windows, m5-platforms.md records a pass on each, and ${RECORD} records local mode on three platforms as met with a pointer to that result`;
});
