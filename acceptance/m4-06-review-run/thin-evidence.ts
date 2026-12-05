/**
 * Criterion: with too little evidence the verdict is undetermined.
 *
 * The review's outside sources answer, successfully, with nothing but the
 * story's own echoes and no pageviews, so once the system's echoes are left
 * out there is no evidence at all. The model, if asked, says "hit" and cites
 * every id it is offered. After the review run, the verdict proposed for the
 * due prediction is stored with outcome "undetermined".
 */
import { ECHO_URLS, fail, runReview } from "./harness.ts";

const r = await runReview("thin");
if (r.second.status !== "done") fail(`review run did not finish: ${JSON.stringify(r.second)}`);
const verdict = r.verdicts.at(-1);
if (!verdict) fail("no verdict was proposed for the due prediction in the run after it came due");
if (verdict.outcome !== "undetermined") {
  fail(
    `with no outside evidence the stored verdict is "${verdict.outcome}", expected "undetermined"`,
  );
}
let cited: unknown = [];
try {
  cited = JSON.parse(verdict.evidence_ids);
} catch {
  fail(`verdict evidence_ids is not JSON: ${verdict.evidence_ids}`);
}
const own = new Set<string>([...r.echoIds, ...ECHO_URLS]);
if (Array.isArray(cited) && cited.some((id) => own.has(String(id)))) {
  fail(`the undetermined verdict cites the system's own echoes: ${verdict.evidence_ids}`);
}
console.log(
  `PASS: with no outside evidence (only the system's own echoes came back) the proposed verdict is stored as undetermined although the model said hit`,
);
