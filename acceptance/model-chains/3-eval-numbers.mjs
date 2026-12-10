// Criterion: "Both providers have eval numbers in ADR 0023's tables,
// including zh and ja readability for summarize."
//
// The numbers come from the `evals` CI workflow (real model calls need
// keys), so this check cannot run them. It checks what the work leaves:
// - The two providers are the ones the pipeline seeds as defaults
//   (local-run.ts): the Workers AI binding provider (@cf/openai/gpt-oss-120b)
//   and the DeepSeek provider, whose model id is read from the defaults.
// - DeepSeek is an eval candidate in evals/providers.json, its key named
//   DEEPSEEK_API_KEY and passed to the eval only from the `evals` workflow's
//   secrets; the eval accepts the provider file offline (not exit 2).
// - ADR 0023 has a table with a row per provider and task (assign and
//   summarize), each with a Contract count n/m; each summarize row has a
//   zh readable and a ja readable count n/m.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ADR, count, fail, isDeepSeek, isWorkersAi, localRun, modelAt, read, tables, WORKERS_AI_MODEL } from "./lib.mjs";

const seeded = localRun("none", "fail").seeded ?? {};
const all = [...(seeded.assignProviders ?? []), ...(seeded.summarizeProviders ?? [])];
const deepseek = all.find(isDeepSeek);
if (!deepseek) fail("the seeded default chains have no DeepSeek provider, so its model id is unknown");
if (!all.some(isWorkersAi)) fail(`the seeded default chains have no Workers AI provider (${WORKERS_AI_MODEL})`);

const evals = JSON.parse(read("evals/providers.json"));
const cand = (evals.candidates ?? []).find((p) => isDeepSeek(p) && p.model === deepseek.model);
if (!cand) fail(`evals/providers.json has no DeepSeek candidate with model ${deepseek.model}`);
if (cand.apiKeyRef !== "DEEPSEEK_API_KEY") fail(`the DeepSeek candidate names its key ${cand.apiKeyRef}, not DEEPSEEK_API_KEY`);
const wf = read(".github/workflows/evals.yml");
if (!/^\s*DEEPSEEK_API_KEY:\s*\$\{\{\s*secrets\.DEEPSEEK_API_KEY\s*\}\}\s*$/m.test(wf))
  fail("the evals workflow does not pass DEEPSEEK_API_KEY from its secrets");
const tmp = mkdtempSync(join(tmpdir(), "bd-model-chains-eval-"));
try {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/_API_KEY$|^CF_AI_TOKEN$/.test(k)) delete env[k];
  const run = spawnSync("bun", ["scripts/eval.ts", "--report", join(tmp, "e.md"), "--json", join(tmp, "e.json")], { env, encoding: "utf8" });
  if (run.status === 2) fail(`the eval refuses its provider file (exit 2): ${(run.stderr || run.stdout).trim().split("\n").at(-1)}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

const adr = read(ADR);
const numbered = tables(adr).filter((t) => {
  const h = t.header.map((c) => c.toLowerCase());
  return h.includes("task") && h.some((c) => c.startsWith("contract")) && h.some((c) => /\bzh\b/.test(c)) && h.some((c) => /\bja\b/.test(c));
});
if (numbered.length === 0) fail(`${ADR} has no table with Task, Contract, zh and ja columns`);
const providers = [
  { label: "Workers AI", model: WORKERS_AI_MODEL, match: (row) => modelAt(row.join(" | "), WORKERS_AI_MODEL) >= 0 },
  {
    label: "DeepSeek",
    model: deepseek.model,
    match: (row) => /deepseek/i.test(row.join(" ")) && modelAt(row.join(" | "), deepseek.model) >= 0,
  },
];
const missing = [];
for (const p of providers) {
  for (const task of ["assign", "summarize"]) {
    const ok = numbered.some((t) => {
      const h = t.header.map((c) => c.toLowerCase());
      const iTask = h.indexOf("task");
      const iContract = h.findIndex((c) => c.startsWith("contract"));
      const iZh = h.findIndex((c) => /\bzh\b/.test(c));
      const iJa = h.findIndex((c) => /\bja\b/.test(c));
      return t.rows.some(
        (row) =>
          p.match(row) &&
          row[iTask]?.toLowerCase().replace(/`/g, "") === task &&
          count(row[iContract]) &&
          (task === "assign" || (count(row[iZh]) && count(row[iJa]))),
      );
    });
    if (!ok) missing.push(`${p.label} ${p.model} ${task}${task === "summarize" ? " (with zh and ja readable)" : ""}`);
  }
}
if (missing.length) fail(`${ADR}'s tables have no counted row for: ${missing.join("; ")}`);
console.log(
  `PASS: ${ADR} has contract counts for Workers AI ${WORKERS_AI_MODEL} and DeepSeek ${deepseek.model} on assign and summarize, with zh and ja readability for summarize; DeepSeek is an eval candidate keyed from the evals workflow's secrets`,
);
