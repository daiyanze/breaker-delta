// Criterion: "Every candidate has metrics."
//
// The metrics come from the `evals` CI workflow (real model calls need keys,
// which only that workflow has), so this check cannot run them. It checks
// what the work leaves behind:
// - The candidates: every provider (name + model) in the eval's provider
//   files under evals/ (any JSON there outside evals/cases/), plus every
//   provider of the default chains the pipeline seeds (check 3's helper).
// - Each candidate's key reaches the eval only from the `evals` workflow's
//   secrets: its `apiKeyRef` is set in evals.yml as `${{ secrets.<same> }}`.
// - The eval accepts the provider files offline (exit 1 "no key", not 2
//   "bad providers file").
// - The model-selection ADR has, for every candidate, a line (table row,
//   list item or paragraph) naming its model with at least one count "n/m",
//   for each task the candidate was run on.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { blocks, fail, selectionAdrs } from "./adr.mjs";

const candidates = new Map(); // model -> { names:Set, tasks:Set, refs:Set }
const add = (p, task) => {
  if (!p || typeof p.model !== "string" || typeof p.baseUrl !== "string") return;
  const c = candidates.get(p.model) ?? { names: new Set(), tasks: new Set(), refs: new Set() };
  c.names.add(p.name);
  c.tasks.add(task);
  if (p.apiKeyRef) c.refs.add(p.apiKeyRef);
  candidates.set(p.model, c);
};
const walk = (dir) => {
  for (const n of readdirSync(dir)) {
    const f = join(dir, n);
    if (statSync(f).isDirectory()) {
      if (f !== join("evals", "cases")) walk(f);
    } else if (n.endsWith(".json")) {
      const json = JSON.parse(readFileSync(f, "utf8"));
      const visit = (v, task) => {
        if (Array.isArray(v)) v.forEach((x) => visit(x, task));
        else if (v && typeof v === "object") {
          if ("model" in v && "baseUrl" in v) add(v, task);
          else for (const [k, x] of Object.entries(v)) visit(x, /assign|summari[sz]e/i.test(k) ? k : task);
        }
      };
      visit(json, "any");
    }
  }
};
walk("evals");

const seeded = JSON.parse(
  execFileSync("bun", ["acceptance/m2-11-model-selection/defaults.ts"], { encoding: "utf8" }),
).stored;
for (const p of seeded?.assignProviders ?? []) add(p, "assign");
for (const p of seeded?.summarizeProviders ?? []) add(p, "summarize");
if (candidates.size === 0) fail("no candidate providers found in evals/ or the default chains");

// Keys only through the evals workflow's secrets.
const workflow = readFileSync(".github/workflows/evals.yml", "utf8");
for (const [model, c] of candidates) {
  for (const ref of c.refs) {
    const wired = new RegExp(`^\\s*${ref}:\\s*\\$\\{\\{\\s*secrets\\.${ref}\\s*\\}\\}\\s*$`, "m");
    if (!wired.test(workflow)) fail(`candidate ${model}: its key ${ref} is not passed to the eval from the evals workflow's secrets`);
  }
}

// The eval reads the provider files (offline: no keys, so no call is made).
const tmp = mkdtempSync(join(tmpdir(), "m2-11-"));
try {
  const env = { ...process.env };
  for (const c of candidates.values()) for (const ref of c.refs) delete env[ref];
  const run = spawnSync("bun", ["scripts/eval.ts", "--report", join(tmp, "e.md"), "--json", join(tmp, "e.json")], { env, encoding: "utf8" });
  if (run.status === 2) fail("the eval refuses the provider or case files (exit 2)");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

const adrs = selectionAdrs();
if (adrs.length === 0) fail("no model-selection ADR in docs/adr (a record after 0022 about the assign and summarize chains)");
const adrBlocks = adrs.flatMap((a) => blocks(a.text));
const count = /\b\d+\s*\/\s*\d+\b/;
const missing = [];
for (const [model, c] of candidates) {
  const rows = adrBlocks.filter((b) => b.includes(model) && count.test(b));
  if (rows.length === 0) {
    missing.push(model);
    continue;
  }
  for (const task of c.tasks) {
    if (task === "any") continue;
    const t = /assign/i.test(task) ? /assign/i : /summari[sz]e/i;
    const adrText = adrs.map((a) => a.text).join("\n");
    // The row names the task, or sits in a section/table headed by it.
    const ok = rows.some((r) => t.test(r)) || adrText.split(/\n(?=#+ )/).some((s) => t.test(s.split("\n")[0]) && s.includes(model) && count.test(s));
    if (!ok) missing.push(`${model} (${task})`);
  }
}
if (missing.length) fail(`the ADR (${adrs.map((a) => a.name).join(", ")}) gives no metric count for: ${missing.join(", ")}`);
console.log(`PASS: ${candidates.size} candidates (${[...candidates.keys()].join(", ")}) each have metric counts in ${adrs.map((a) => a.name).join(", ")}, keys only from the evals workflow's secrets`);
