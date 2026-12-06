// Criterion: "Chinese and Japanese summaries are spot-checked by the owner."
// As updated on 2026-12-06: the spot-check is done by a tool-less model
// session (invariant 6) and its verdict is recorded in the ADR.
//
// The spot-check itself cannot be seen from here (it reads model answers a
// coding session must not read). This checks the record: the model-selection
// ADR has a passage (paragraph, list item or table row, or a section headed
// by it) about a spot-check that names both Chinese and Japanese, says it was
// tool-less, and names a summarize candidate's model whose output it judged.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { blocks, fail, selectionAdrs } from "./adr.mjs";

const adrs = selectionAdrs();
if (adrs.length === 0) fail("no model-selection ADR in docs/adr (a record after 0022 about the assign and summarize chains)");

const models = new Set();
const providers = JSON.parse(readFileSync("evals/providers.json", "utf8"));
for (const p of providers.summarize ?? []) models.add(p.model);
const seeded = JSON.parse(
  execFileSync("bun", ["acceptance/m2-11-model-selection/defaults.ts"], { encoding: "utf8" }),
).stored;
for (const p of seeded?.summarizeProviders ?? []) models.add(p.model);

const zh = /Chinese|\bzh\b|中文|简体/i;
const ja = /Japanese|\bja\b|日本語/i;
const spot = /spot[- ]?check/i;
const toolless = /tool-?less|without tools|no tools/i;

const passages = [];
for (const a of adrs) {
  passages.push(...blocks(a.text));
  passages.push(...a.text.split(/\n(?=#+ )/).filter((s) => spot.test(s.split("\n")[0])));
}
const found = passages.find(
  (p) => spot.test(p) && zh.test(p) && ja.test(p) && toolless.test(p) && [...models].some((m) => p.includes(m)),
);
if (!found) {
  const near = passages.filter((p) => spot.test(p)).length;
  fail(
    `the ADR (${adrs.map((a) => a.name).join(", ")}) has no passage recording a tool-less Chinese and Japanese spot-check of a summarize candidate (${near} passages mention a spot-check)`,
  );
}
console.log(`PASS: ${adrs.map((a) => a.name).join(", ")} records a tool-less Chinese and Japanese spot-check of a summarize candidate`);
