/**
 * Criterion: the system's own echoes are never used as evidence.
 *
 * The review's outside sources answer with the story's own echoes (same URL,
 * same title) mixed in with three outside articles and pageviews; the model
 * cites every id it is offered. After the review run:
 * - the run finished and a verdict was proposed for the due prediction,
 *   citing at least one evidence id;
 * - no cited evidence id is an echo id or an echo URL;
 * - no input given to the review model holds an echo URL or an echo id;
 * - no table the work added holds an echo URL or an echo id.
 */
import { ECHO_URLS, fail, runReview } from "./harness.ts";

const r = await runReview("rich");
if (r.second.status !== "done") fail(`review run did not finish: ${JSON.stringify(r.second)}`);
const verdict = r.verdicts.at(-1);
if (!verdict) fail("no verdict was proposed for the due prediction in the run after it came due");
let cited: unknown;
try {
  cited = JSON.parse(verdict.evidence_ids);
} catch {
  fail(`verdict evidence_ids is not JSON: ${verdict.evidence_ids}`);
}
if (!Array.isArray(cited) || cited.length === 0) {
  fail(
    `the verdict cites no evidence although outside evidence was available (${verdict.evidence_ids})`,
  );
}
const own = new Set<string>([...r.echoIds, ...ECHO_URLS]);
const bad = cited.filter((id) => own.has(String(id)));
if (bad.length > 0)
  fail(`the verdict cites the system's own echoes as evidence: ${bad.join(", ")}`);

for (const call of r.calls) {
  const text = JSON.stringify(call.args);
  for (const url of ECHO_URLS) {
    if (text.includes(url))
      fail(`the review model (${call.driverKey}.${call.method}) was offered own echo ${url}`);
  }
  for (const id of r.echoIds) {
    if (text.includes(`"${id}"`))
      fail(`the review model (${call.driverKey}.${call.method}) was offered own echo id ${id}`);
  }
}
for (const { name, text } of r.newTableText()) {
  for (const s of [...ECHO_URLS, ...r.echoIds]) {
    if (text.includes(s)) fail(`table ${name} stores the system's own echo ${s}`);
  }
}
console.log(
  `PASS: the review proposed a verdict citing ${cited.length} evidence id(s), none of them the system's own echoes, which were also kept out of the model input and the evidence tables`,
);
