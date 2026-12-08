// Criterion: "The default chains match the eval; a provider whose key is
// missing is still left out, so a keyless install calls nothing new."
//
// Real surface, offline: the local adapter's own runs on fresh folders
// (local-run.ts), settings seeded by the pipeline, model requests to a stub
// fetch. Proves:
// - The seeded assign chain holds Workers AI (@cf/openai/gpt-oss-120b) and
//   DeepSeek; the seeded summarize chain holds DeepSeek.
// - ADR 0023 has a counted chain row per task (Contract n/m, n > 0) that
//   names the seeded chain's models in the seeded order: the shipped chains
//   are the measured ones.
// - Keyless (no secret at all): a whole run makes no model request.
// - Every key but DEEPSEEK_API_KEY set, every request failing so each chain
//   tries all its providers: no request reaches DeepSeek's host, the others
//   are called, and every request carries its key.
import { ADR, chatCalls, count, fail, host, isDeepSeek, isWorkersAi, localRun, modelAt, read, tables, WORKERS_AI_MODEL } from "./lib.mjs";

const keyless = localRun("none", "fail");
const s = keyless.seeded ?? {};
const assign = s.assignProviders ?? [];
const summarize = s.summarizeProviders ?? [];
const show = (c) => c.map((p) => `${p.name} ${p.model}`).join(" -> ") || "empty";
if (!assign.some(isWorkersAi)) fail(`the default assign chain has no Workers AI (${WORKERS_AI_MODEL}): ${show(assign)}`);
if (!assign.some(isDeepSeek)) fail(`the default assign chain has no DeepSeek: ${show(assign)}`);
if (!summarize.some(isDeepSeek)) fail(`the default summarize chain has no DeepSeek: ${show(summarize)}`);
for (const p of [...assign, ...summarize].filter(isDeepSeek)) {
  if (p.apiKeyRef !== "DEEPSEEK_API_KEY") fail(`DeepSeek names its key ${p.apiKeyRef}, not DEEPSEEK_API_KEY`);
  if (host(p.baseUrl) !== "api.deepseek.com") fail(`DeepSeek's base URL is ${p.baseUrl}, not on api.deepseek.com`);
}

// The ADR's chain table: the shipped order is the measured one.
const chainTables = tables(read(ADR)).filter((t) => {
  const h = t.header.map((c) => c.toLowerCase());
  return h.includes("task") && h.some((c) => c.startsWith("contract")) && h.some((c) => /chain/.test(c));
});
for (const [task, chain] of [["assign", assign], ["summarize", summarize]]) {
  const ok = chainTables.some((t) => {
    const h = t.header.map((c) => c.toLowerCase());
    const iTask = h.indexOf("task");
    const iChain = h.findIndex((c) => /chain/.test(c));
    const iContract = h.findIndex((c) => c.startsWith("contract"));
    return t.rows.some((row) => {
      if (row[iTask]?.toLowerCase().replace(/`/g, "") !== task) return false;
      const c = count(row[iContract]);
      if (!c || c.n === 0) return false;
      let text = row[iChain] ?? "";
      for (const p of chain) {
        const at = modelAt(text, p.model);
        if (at < 0) return false;
        text = text.slice(at + p.model.length);
      }
      return true;
    });
  });
  if (!ok) fail(`${ADR} has no counted ${task} chain row naming the default chain in order: ${show(chain)}`);
}

// Keyless: nothing is called.
const keylessCalls = chatCalls(keyless);
if (keylessCalls.length) fail(`a keyless install made ${keylessCalls.length} model request(s), the first to ${keylessCalls[0].url}`);
const ks = keyless.steps.find((x) => x.step === "assign");
if (!ks || !JSON.parse(ks.output ?? "{}").skipped) fail(`keyless, the assign step was not skipped: ${ks?.status} ${ks?.output}`);

// DeepSeek's key missing: left out, the rest still called with their keys.
const nods = localRun("no-deepseek", "fail");
const calls = chatCalls(nods);
const toDs = calls.filter((c) => host(c.url) === "api.deepseek.com" || /deepseek/i.test(c.model ?? ""));
if (toDs.length) fail(`with DEEPSEEK_API_KEY unset, ${toDs.length} request(s) still went to DeepSeek`);
const keyless2 = calls.filter((c) => !c.keyed);
if (keyless2.length) fail(`a request went without its key: ${keyless2[0].url}`);
const others = [...assign, ...summarize].filter((p) => !isDeepSeek(p) && !isWorkersAi(p));
const reached = others.filter((p) => calls.some((c) => c.url.startsWith(p.baseUrl.replace(/\/$/, ""))));
if (reached.length === 0)
  fail("with DEEPSEEK_API_KEY unset, the other providers were not called either");
console.log(
  `PASS: default chains assign ${show(assign)} and summarize ${show(summarize)} match ${ADR}'s counted chain rows; keyless, a run makes no model request; without DEEPSEEK_API_KEY, DeepSeek is left out and ${[...new Set(reached.map((p) => p.name))].join(", ")} still called with their keys`,
);
