// Criterion: "Each owner decision above is marked as the owner's; each
// proposal as the agent's (L16)."
//
// Reads the decision records (ADR 0023 and docs/providers.md): their "who
// decided" tables, rows whose last cell says who decided. Proves:
// - each of the issue's four owner decisions of 2026-12-07 has a row marked
//   the owner's with that date: free quota and cheap, no subscription;
//   Workers AI through the binding; DeepSeek as a paid fallback; the site
//   public, no Cloudflare Access on bd-web;
// - the issue's proposals have rows marked the agent's: the default chains,
//   with Workers AI and DeepSeek, and DeepSeek's cost estimate;
// - no row marked the owner's on 2026-12-07 claims the default chains or
//   the cost estimate (L16: an owner's decision is never widened).
import { ADR, fail, read, tables } from "./lib.mjs";

const rows = [];
for (const path of [ADR, "docs/providers.md"]) {
  for (const t of tables(read(path))) {
    if (!/decided|who|by/i.test(t.header.at(-1) ?? "")) continue;
    for (const r of t.rows) rows.push({ path, what: r.slice(0, -1).join(" | "), by: r.at(-1) ?? "" });
  }
}
const owner = rows.filter((r) => /owner/i.test(r.by) && r.by.includes("2026-12-07"));
const agent = rows.filter((r) => /agent/i.test(r.by) && !/owner,? 2026/i.test(r.by));
const ownerTopics = [
  ["free quota and cheap, no subscription", /free (quota|tier)|cheap|subscription/i],
  ["Workers AI through the binding", /(workers ai|workers-ai).*binding|binding.*(workers ai|workers-ai)|CF_AI_TOKEN/i],
  ["DeepSeek as a paid fallback", /deepseek/i],
  ["the site public, no Cloudflare Access", /\baccess\b|public/i],
];
const missing = ownerTopics.filter(([, re]) => !owner.some((r) => re.test(r.what))).map(([n]) => n);
if (missing.length) fail(`no row marks as the owner's (2026-12-07): ${missing.join("; ")}`);
const agentTopics = [
  ["the default chains with Workers AI and DeepSeek", /^(?=.*\bchains?\b)(?=.*(deepseek|workers ai)).*$/is],
  ["DeepSeek's cost estimate", /estimate|cost|budget|dollars?|US\$|\$\s*\d/i],
];
const missingAgent = agentTopics.filter(([, re]) => !agent.some((r) => re.test(r.what))).map(([n]) => n);
if (missingAgent.length) fail(`no row marks as the agent's proposal: ${missingAgent.join("; ")}`);
const widened = owner.filter((r) => /default chains?|the chains below|estimate|dollars?|US\$|\$\s*\d/i.test(r.what));
if (widened.length) fail(`a row marks an agent's proposal as the owner's: ${widened[0].path}: ${widened[0].what}`);
console.log(
  `PASS: the decision records mark the 4 owner decisions of 2026-12-07 as the owner's and the default chains and DeepSeek's cost estimate as the agent's (${owner.length} owner rows, ${agent.length} agent rows)`,
);
