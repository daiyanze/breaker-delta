// Criterion: "Contract, citations, languages and publishable do not drop."
//
// Runs the real eval command (`bun scripts/eval.ts`) over the committed cases
// and the committed providers file, offline: `fake-model.ts` is preloaded as
// every model host and answers each case with the deterministic fake, keys are
// placeholders, and the providers file is a temporary copy with request
// spacing set to 0 (same chains). It passes when the eval measured a new
// summarize prompt (not `summarize-v1`), exits 0, and its summarize row has
// every committed case in contract, citations, languages and publishable, as
// `summarize-v1` has under the same stand-in, with zh and ja both judged by
// the spot-check. What hosted models score is CI's (see COVERAGE.md).
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const fail = (msg) => {
  console.log(`FAIL: ${msg}`);
  process.exit(1);
};

const dir = mkdtempSync(join(tmpdir(), "bd-eval-ja-"));
let run;
let result;
try {
  const providers = JSON.parse(readFileSync("evals/providers.json", "utf8"));
  writeFileSync(join(dir, "providers.json"), JSON.stringify({ ...providers, spacingMs: 0 }));
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/_API_KEY$|^BD_PROVIDER_KEYS$/.test(k)) delete env[k];
  for (const p of [...providers.summarize, ...providers.assign, ...(providers.review ?? [])])
    if (p.apiKeyRef) env[p.apiKeyRef] = "placeholder-not-a-key";
  env.BUN_OPTIONS = `--preload=${resolve("acceptance/m2-11a-japanese/fake-model.ts")}`;
  run = spawnSync(
    "bun",
    ["scripts/eval.ts", "--providers", join(dir, "providers.json"), "--json", join(dir, "r.json")],
    { encoding: "utf8", env, timeout: 300_000 },
  );
  try {
    result = JSON.parse(readFileSync(join(dir, "r.json"), "utf8"));
  } catch {}
} finally {
  rmSync(dir, { recursive: true, force: true });
}
if (!result)
  fail(
    `the eval wrote no result (exit ${run.status}): ${(run.stdout + run.stderr).split("\n").slice(0, 3).join(" ")}`,
  );

const committed = readdirSync("evals/cases/summarize").filter((f) => f.endsWith(".json")).length;
const s = result.tasks.find((t) => t.task === "summarize");
if (s?.status !== "ran") fail(`the eval did not run summarize (status ${s?.status})`);
if (s.prompt === "summarize-v1")
  fail("the eval measured `summarize-v1`: no new summarize prompt ships to measure");
if (run.status !== 0) fail(`the eval exited ${run.status}`);
if (s.cases !== committed) fail(`summarize ran ${s.cases} cases, ${committed} are committed`);
const m = s.metrics;
for (const name of ["contract", "citations", "languages", "publishable"]) {
  const r = m[name];
  if (!r || r.n !== committed || r.of !== committed)
    fail(
      `summarize ${name} is ${r?.n}/${r?.of}, below ${committed}/${committed} (summarize-v1 under the same stand-in)`,
    );
}
const langs = m.review?.langs ?? [];
for (const lang of ["zh", "ja"]) {
  const l = langs.find((x) => x.lang === lang);
  if (!l || l.readable.of === 0) fail(`the spot-check judged no ${lang} text`);
}
console.log(
  `PASS: offline eval of \`${s.prompt}\` on ${committed} committed cases keeps contract, citations, languages and publishable at ${committed}/${committed}, spot-check reads zh and ja`,
);
