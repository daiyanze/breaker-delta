// Criterion: "On Cloudflare, an assign call answered by Workers AI over the
// binding passes the contract, with no `CF_AI_TOKEN` set."
//
// Real surface, offline: the built bd-pipeline Worker runs one cron run in
// the Workers runtime (miniflare) with the bindings of wrangler.jsonc and no
// secret at all (cf-run.ts). Its Workers AI binding is a stand-in reached
// over RPC, as `env.AI.run` is; it answers an assign request with a valid
// answer. Proves: wrangler.jsonc binds Workers AI; with the settings the
// Worker seeds itself, the assign step calls `@cf/openai/gpt-oss-120b`
// through the binding, with messages and no tools; no request goes to the
// Cloudflare HTTP API; the answer passes the contract and both echoes get
// their topic.
import { execFileSync } from "node:child_process";

const fail = (m) => {
  console.error(`FAIL: ${m}`);
  process.exit(1);
};
const r = JSON.parse(
  execFileSync("bun", ["acceptance/model-chains/cf-run.ts"], { encoding: "utf8", maxBuffer: 64 << 20 }),
);
if (r.buildError) fail(`the Worker does not build:\n${r.buildError}`);
if (r.error) fail(`the run did not finish: ${r.error}`);
if (!r.aiBinding) fail("apps/pipeline/wrangler.jsonc binds no Workers AI (`ai.binding`)");
if (r.outcome !== "ok") fail(`the cron handler ended ${r.outcome}`);
const viaHttp = r.outbound.filter((u) => /api\.cloudflare\.com|\/ai\/v1\//.test(u));
if (viaHttp.length) fail(`Workers AI was called over HTTP, not the binding: ${viaHttp[0]}`);
const assign = r.steps.find((s) => s.step === "assign");
if (!assign) fail("the run has no assign step");
const out = JSON.parse(assign.output ?? "{}");
const calls = r.calls.filter((c) => JSON.parse(c.echo_ids).length > 0);
if (calls.length === 0)
  fail(`no assign call reached the Workers AI binding (assign step: ${assign.status} ${assign.output})`);
for (const c of calls) {
  if (c.model !== "@cf/openai/gpt-oss-120b") fail(`the binding was called with model ${c.model}, not @cf/openai/gpt-oss-120b`);
  const keys = JSON.parse(c.input_keys);
  if (!keys.includes("messages")) fail(`the binding call sent no messages (inputs: ${keys.join(", ")})`);
  const tooly = [...keys, ...JSON.parse(c.option_keys)].filter((k) => /tool|function/i.test(k));
  if (tooly.length) fail(`the binding call is not tool-less: it passed ${tooly.join(", ")}`);
}
if (assign.status !== "done" || out.assigned !== 2 || out.rejected !== 0)
  fail(`the binding's answer did not pass: assign step ${assign.status} ${assign.output}`);
const placed = r.echoes.filter((e) => e.topic_id);
if (placed.length !== 2) fail(`only ${placed.length} of 2 echoes have a topic after the run`);
console.log(
  `PASS: on the built Worker with no CF_AI_TOKEN, assign called @cf/openai/gpt-oss-120b over the ${r.aiBinding} binding (${calls.length} call, messages only, no tools) and its answer placed 2/2 echoes`,
);
