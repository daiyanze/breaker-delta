#!/bin/sh
# Criterion (update of 2026-12-06): "The chosen chains become the defaults of
# `assignProviders` and `summarizeProviders` in `@bd/contracts` (now `[]`),
# so production needs no hand-written settings row (#54)."
#
# Real surface, offline: a fresh database with no settings row; the pipeline
# seeds its settings and the stored row is read back. Both chains must be
# non-empty, every provider hosted (https) with its key named by
# `apiKeyRef` (never a key value), and a run built from that row must call
# each chain's providers, in order, with the key read from the named secret.
# The model calls go to a stub fetch: no network, no secret.
set -eu
dir="acceptance/m2-11-model-selection"
out="$(bun "$dir/defaults.ts")"
OUT="$out" bun -e '
const r = JSON.parse(process.env.OUT);
const fail = (m) => { console.error("FAIL: " + m); process.exit(1); };
if (!r.stored) fail("no settings row was seeded on a fresh database");
const tasks = { assign: "assignProviders", summarize: "summarizeProviders" };
const shown = [];
for (const [task, key] of Object.entries(tasks)) {
  const chain = r.stored[key];
  if (!Array.isArray(chain) || chain.length === 0)
    fail(`the seeded settings row has an empty ${key}: production would need a hand-written settings row`);
  for (const p of chain) {
    if (!/^https:\/\//.test(p.baseUrl)) fail(`${key} provider ${p.name} is not a hosted https endpoint (${p.baseUrl})`);
    if (typeof p.apiKeyRef !== "string" || !/^[A-Z][A-Z0-9_]*$/.test(p.apiKeyRef))
      fail(`${key} provider ${p.name} does not name its key as an environment variable (apiKeyRef)`);
    const extra = Object.keys(p).filter((k) => !["name", "baseUrl", "model", "apiKeyRef"].includes(k));
    if (extra.length) fail(`${key} provider ${p.name} stores ${extra.join(", ")}`);
  }
  if (!r[`${task}Driver`]) fail(`a run built from the seeded settings has no ${task} model`);
  const calls = r[`${task}Calls`];
  const want = chain.map((p) => ({
    url: p.baseUrl.replace(/\/$/, "") + "/chat/completions",
    auth: `Bearer test-key-for-${p.apiKeyRef}`,
  }));
  const seen = [];
  for (const c of calls) if (!seen.some((s) => s.url === c.url)) seen.push(c);
  if (seen.length !== want.length || want.some((w, i) => seen[i].url !== w.url || seen[i].auth !== w.auth))
    fail(`${task} called ${JSON.stringify(seen.map((s) => s.url))}, not the default chain ${JSON.stringify(want.map((w) => w.url))} with each key from its named secret`);
  shown.push(`${task}: ${chain.map((p) => `${p.name} ${p.model}`).join(" -> ")}`);
}
console.log(`PASS: a fresh database seeds non-empty default chains, keys by name only, and a run calls them in order (${shown.join("; ")})`);
'
