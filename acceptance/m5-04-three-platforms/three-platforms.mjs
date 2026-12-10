// Criterion: "Each platform completes a run from a clean environment by
// following the docs" - on each of macOS, Linux and Windows.
//
// Check 1 runs the job on this machine's OS; no check can run a GitHub
// runner of the other two. This check reads the workflows as Actions does
// and proves that one job, on a GitHub-hosted runner of each of the three
// OSes, runs steps that follow the docs on every one of them:
//   - its matrix gives it an ubuntu-, a macos- and a windows- runner, none
//     self-hosted (a fresh hosted runner is the clean environment);
//   - on each runner, the steps left once `if:` is worked out for that OS
//     read README.md or the document with the Quickstart, themselves or
//     through a script they run;
//   - nothing lets a platform fail unseen or start from a used state: no
//     `continue-on-error`, no `actions/cache` step, `fail-fast` off so one
//     OS failing does not cancel the others;
//   - it runs when the docs change: it has a push or pull_request trigger
//     whose path filters do not leave README.md out.

import { relative } from "node:path";
import {
  evaluate,
  followsDocs,
  jobs,
  PLATFORMS,
  quickstartDoc,
  root,
  stepsFor,
} from "./workflow.mjs";

function fail(message) {
  throw new Error(message);
}

/** Whether a push or pull_request trigger of the workflow runs when `file` changes. */
function triggeredBy(workflow, file) {
  let on = workflow.on ?? workflow.true; // YAML 1.1 reads a bare `on` as true
  if (typeof on === "string") on = { [on]: null };
  if (Array.isArray(on)) on = Object.fromEntries(on.map((e) => [e, null]));
  if (!on || typeof on !== "object") return false;
  for (const event of ["pull_request", "push"]) {
    if (!(event in on)) continue;
    const cfg = on[event] ?? {};
    if (Array.isArray(cfg.paths)) {
      let hit = false;
      for (const p of cfg.paths) {
        const neg = p.startsWith("!");
        if (new Bun.Glob(neg ? p.slice(1) : p).match(file)) hit = !neg;
      }
      if (hit) return true;
      continue;
    }
    if (Array.isArray(cfg["paths-ignore"])) {
      if (cfg["paths-ignore"].some((p) => new Bun.Glob(p).match(file))) continue;
    }
    return true;
  }
  return false;
}

function main() {
  const doc = quickstartDoc();
  if (!doc) fail("README.md has no Quickstart and links to no document with one");
  const docs = [...new Set(["README.md", relative(root, doc).replace(/\\/g, "/")])];
  const all = Object.keys(PLATFORMS);
  const seen = [];
  for (const entry of jobs()) {
    const where = `${entry.file} job "${entry.id}"`;
    const following = all.filter((p) =>
      entry.runs.some((r) => r.platform === p && followsDocs(stepsFor(entry, r))),
    );
    if (following.length === 0) continue;
    const problems = [];
    const missing = all.filter((p) => !following.includes(p));
    if (missing.length)
      problems.push(
        `on ${missing.map((p) => PLATFORMS[p].name).join(" and ")} it has no GitHub-hosted runner whose steps follow the docs`,
      );
    if (entry.job["continue-on-error"] !== undefined && entry.job["continue-on-error"] !== false)
      problems.push("the job has continue-on-error, so a failing platform would not fail it");
    if (entry.job.strategy?.["fail-fast"] !== false)
      problems.push("fail-fast is not false, so one platform failing would cancel the others");
    for (const r of entry.runs) {
      for (const s of stepsFor(entry, r)) {
        if (
          s["continue-on-error"] &&
          evaluate(String(s["continue-on-error"]), {
            runner: { os: PLATFORMS[r.platform].os },
            matrix: r.matrix,
          })
        )
          problems.push(`step "${s.name ?? s.uses ?? s.run}" on ${r.label} has continue-on-error`);
        if (typeof s.uses === "string" && /^actions\/cache(\/|@)/.test(s.uses))
          problems.push(
            `step "${s.name ?? s.uses}" on ${r.label} restores a cache, so the runner does not start clean`,
          );
      }
    }
    for (const d of docs)
      if (!triggeredBy(entry.workflow, d))
        problems.push(`no push or pull_request trigger of ${entry.file} runs when ${d} changes`);
    if (problems.length === 0) {
      const labels = all.map((p) => entry.runs.find((r) => r.platform === p).label).join(", ");
      console.log(
        `PASS: ${where} runs on fresh GitHub-hosted runners (${labels}); on each, the steps for that OS follow ${docs.join(" and ")}; no platform can fail unseen (fail-fast off, no continue-on-error, no cache); it runs when ${docs.join(" or ")} changes`,
      );
      return;
    }
    seen.push(`${where}: ${[...new Set(problems)].join("; ")}`);
  }
  if (seen.length === 0)
    fail(
      `no job in .github/workflows follows ${docs.join(" or ")} (no step, and no script a step runs, reads it) on any GitHub-hosted runner, so no workflow verifies macOS, Linux and Windows by following the docs`,
    );
  fail(seen.join("\n"));
}

try {
  main();
} catch (err) {
  console.error(`FAIL: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
