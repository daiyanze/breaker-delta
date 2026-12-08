// Criterion: "In local mode, the binding provider is skipped and the rest of
// the chain runs."
//
// Real surface, offline: the local adapter (`startPipeline`, as `bun run
// local` starts it) runs once on a fresh folder with fixture sources and the
// settings it seeds itself (local-run.ts). Every provider key of the seeded
// chains is set, and CF_AI_TOKEN too, so nothing is left out for a missing
// key. Model requests go to a stub fetch that answers assign validly.
// Proves: the seeded assign chain holds the Workers AI binding provider;
// local mode makes no request for it (no `@cf/` model, nothing to
// api.cloudflare.com, nothing that is not https); the first assign request
// goes to the next provider of the chain, and its answer places the echoes.
import { chatCalls, fail, host, isWorkersAi, localRun, WORKERS_AI_MODEL } from "./lib.mjs";

const r = localRun("all", "assign");
const chain = r.seeded?.assignProviders ?? [];
if (!chain.some(isWorkersAi))
  fail(`the seeded default assign chain has no Workers AI binding provider (${WORKERS_AI_MODEL}): ${chain.map((p) => `${p.name} ${p.model}`).join(" -> ") || "empty"}`);
const rest = chain.filter((p) => !isWorkersAi(p));
if (rest.length === 0) fail("the assign chain has no provider besides Workers AI");
const calls = chatCalls(r);
const forBinding = calls.filter(
  (c) => c.model?.startsWith("@cf/") || host(c.url) === "api.cloudflare.com" || !c.url.startsWith("https://"),
);
if (forBinding.length) fail(`local mode sent a request for the binding provider: ${forBinding[0].url} (${forBinding[0].model})`);
const assignCalls = calls.filter((c) => c.assign);
const want = `${rest[0].baseUrl.replace(/\/$/, "")}/chat/completions`;
if (assignCalls.length === 0) fail("the rest of the assign chain was not called");
if (assignCalls[0].url !== want || assignCalls[0].model !== rest[0].model)
  fail(`the first assign request went to ${assignCalls[0].url} (${assignCalls[0].model}), not the next provider ${rest[0].name} ${rest[0].model}`);
const step = r.steps.find((s) => s.step === "assign");
const out = JSON.parse(step?.output ?? "{}");
if (step?.status !== "done" || !(out.echoes > 0) || out.assigned !== out.echoes)
  fail(`the assign step did not place the echoes: ${step?.status} ${step?.output}`);
console.log(
  `PASS: local mode skipped the Workers AI binding provider and assign ran on ${rest[0].name} ${rest[0].model}, placing ${out.assigned}/${out.echoes} echoes`,
);
