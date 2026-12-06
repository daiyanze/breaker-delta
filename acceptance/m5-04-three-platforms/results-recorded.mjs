// Criterion: "... results are recorded."
//
// The owner's decision puts the results in docs/spikes/m5-platforms.md. No
// check can see a GitHub Actions run (no network), so this one reads the
// record and proves it is a record of the job that follows the docs:
//   - the file exists;
//   - it names the workflow file of the job that follows the docs on all
//     three OSes (the job check 2 finds);
//   - it links a run of this repository's Actions
//     (https://github.com/<owner>/<repo>/actions/runs/<id>) and dates it;
//   - Linux, macOS and Windows each have a result, and it is a pass: in a
//     table, a cell under that OS's column; otherwise a line naming the OS.
import { spawnSync } from "node:child_process";
import { basename, join } from "node:path";
import { followsDocs, jobs, PLATFORMS, read, root, stepsFor } from "./workflow.mjs";

const RECORD = "docs/spikes/m5-platforms.md";

const NAMES = {
  linux: /\b(linux|ubuntu)/i,
  macos: /\b(macos|mac os|darwin)/i,
  windows: /\bwindows/i,
};
const PASS = /\b(pass|passed|passes|ok|success|succeeded)\b|✅|✓/i;
const FAIL = /\b(fail|failed|fails|failure|error|cancelled|skipped)\b|❌|✗/i;

function fail(message) {
  throw new Error(message);
}

function repoPath() {
  const r = spawnSync("git", ["remote", "get-url", "origin"], { cwd: root, encoding: "utf8" });
  const m = (r.stdout ?? "").trim().match(/github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/);
  return m ? m[1] : null;
}

/** The result recorded for each OS: { linux: [cells or lines], ... }. */
function resultsByOs(text) {
  const out = { linux: [], macos: [], windows: [] };
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*\|/.test(lines[i])) continue;
    // A table: a header row, a separator row, then rows.
    const cells = (l) =>
      l
        .trim()
        .replace(/^\||\|$/g, "")
        .split("|")
        .map((c) => c.trim());
    const header = cells(lines[i]);
    if (!/^\s*\|?\s*:?-{3,}/.test(lines[i + 1] ?? "")) continue;
    let j = i + 2;
    const cols = Object.fromEntries(
      Object.keys(out).map((p) => [p, header.findIndex((h) => NAMES[p].test(h))]),
    );
    for (; j < lines.length && /^\s*\|/.test(lines[j]); j++) {
      const row = cells(lines[j]);
      for (const p of Object.keys(out)) {
        if (cols[p] >= 0 && row[cols[p]] !== undefined) out[p].push(row[cols[p]]);
        else if (row.some((c) => NAMES[p].test(c))) out[p].push(row.join(" | "));
      }
    }
    i = j - 1;
  }
  for (const line of lines) {
    if (/^\s*\|/.test(line)) continue;
    for (const p of Object.keys(out))
      if (NAMES[p].test(line) && (PASS.test(line) || FAIL.test(line))) out[p].push(line.trim());
  }
  return out;
}

function main() {
  const text = read(join(root, RECORD));
  if (text === null)
    fail(`${RECORD} does not exist: no results of the three platforms are recorded`);

  const all = Object.keys(PLATFORMS);
  const job = jobs().find((e) =>
    all.every((p) => e.runs.some((r) => r.platform === p && followsDocs(stepsFor(e, r)))),
  );
  if (!job)
    fail(
      `${RECORD} exists, but no workflow job follows the docs on all three OSes, so it records no such job`,
    );
  const wf = basename(job.file);
  const problems = [];
  if (!text.includes(wf))
    problems.push(`it does not name ${wf}, the workflow of the job that follows the docs`);

  const repo = repoPath();
  const runRe = repo
    ? new RegExp(`https://github\\.com/${repo.replace(/[.]/g, "\\.")}/actions/runs/\\d+`)
    : /https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/actions\/runs\/\d+/;
  const link = text.match(runRe);
  if (!link) problems.push(`it links no run of ${repo ?? "this repository"}'s GitHub Actions`);
  const date = text.match(/\b20\d\d-[01]\d-[0-3]\d\b/);
  if (!date) problems.push("it gives no date (YYYY-MM-DD) for the run");

  const results = resultsByOs(text);
  for (const p of all) {
    const name = PLATFORMS[p].name;
    const got = results[p];
    if (got.length === 0) problems.push(`it records no result for ${name}`);
    else if (got.some((c) => FAIL.test(c) && !PASS.test(c)))
      problems.push(`it records a failure for ${name}: "${got.find((c) => FAIL.test(c))}"`);
    else if (!got.some((c) => PASS.test(c)))
      problems.push(`it records no pass for ${name}: "${got[0]}"`);
  }
  if (problems.length) fail(`${RECORD}: ${problems.join("; ")}`);
  console.log(
    `PASS: ${RECORD} records ${wf} (job "${job.id}") passing on Linux, macOS and Windows, with run ${link[0]} on ${date[0]}`,
  );
}

try {
  main();
} catch (err) {
  console.error(`FAIL: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
