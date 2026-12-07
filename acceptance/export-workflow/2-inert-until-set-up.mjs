// Request (issue #85, after PR #432): the scheduled export "does nothing
// until the owner has set it up".
//
// Runs the repository's scheduled export workflow as its schedule would
// (sim.ts) with nothing set up for the export: no repository named, no push
// credential. The Cloudflare secrets are set, as they are today, so the gate
// cannot be them.
//
// Proof:
//   - a scheduled workflow that runs the export exists (else there is
//     nothing to be inert);
//   - the run does not fail: no step exits non-zero, so the owner gets no
//     failed run on every schedule;
//   - Cloudflare is never called: no wrangler call at all;
//   - nothing is pushed;
//   - no job that runs waits in the `production` environment, which
//     requires the owner's review (deploy.yml): a scheduled job there would
//     ask the owner for approval on every schedule.
import { describeFailures, fail, failedSteps, requireWorkflow, scratch, sim } from "./lib.mjs";

const dir = scratch();
const r = sim("bare", dir);
requireWorkflow(r);
if (r.leftover.length) fail(`the run left files in the repository: ${r.leftover.join(", ")}`);
if (failedSteps(r).length) fail(`before the owner set anything up, the scheduled run fails: ${describeFailures(r)}`);
if (r.wrangler.length) fail(`before the owner set anything up, the scheduled run calls Cloudflare: ${r.wrangler.map((c) => `wrangler ${c.argv.join(" ")}`).join("; ")}`);
if (r.refs.length) fail("before the owner set anything up, the scheduled run pushed an export");
const waiting = r.jobs.filter((j) => j.result !== "skipped" && j.environment === "production");
if (waiting.length) fail(`before the owner set anything up, job ${waiting.map((j) => j.id).join(", ")} runs in the production environment, which waits for the owner's review on every schedule`);

const ran = r.jobs.filter((j) => j.ran).length;
console.log(
  `with nothing set up, the scheduled run of ${r.workflows.join(", ")} succeeds (${ran} of ${r.jobs.length} jobs ran) without calling Cloudflare or pushing anything`,
);
