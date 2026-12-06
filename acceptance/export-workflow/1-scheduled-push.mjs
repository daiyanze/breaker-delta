// Request (issue #85, after PR #432): a scheduled export run on Cloudflare's
// data that pushes to the repository the owner names.
//
// Runs the repository's scheduled export workflow as its schedule would
// (sim.ts), with the owner's setup in place: the repository variable or
// secret that names the repository holds a local bare repository standing in
// for the public data repository, a push key is given, and the Cloudflare
// secrets are set. Cloudflare is a fake wrangler over two stand-in D1
// databases: bd-content (three real pipeline runs, one topic named with a
// random marker) and bd-private (subscriber, send and delivery of random
// markers).
//
// Proof:
//   - the run ends with no failed step;
//   - it exported the production content database: `wrangler d1 export` of
//     bd-content with --remote, and no wrangler call names another database
//     (bd-private is never read);
//   - it pushed to the repository the owner named: a branch is there whose
//     export's topics hold the marker topic name, which exists only in the
//     stand-in bd-content;
//   - nothing pushed holds a private value or a private table.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  allObjects,
  checkoutNewest,
  describeFailures,
  fail,
  failedSteps,
  requireWorkflow,
  scratch,
  sim,
} from "./lib.mjs";

const dir = scratch();
const r = sim("setup", dir);
requireWorkflow(r);
if (r.leftover.length) fail(`the run left files in the repository: ${r.leftover.join(", ")}`);
if (!r.jobs.some((j) => j.ran)) fail(`with the owner's setup in place, no job of ${r.workflows.join(", ")} ran on the schedule`);
if (failedSteps(r).length) fail(`the scheduled run failed: ${describeFailures(r)}`);

const dbArg = (argv) => argv.slice(2).find((a, i, all) => !a.startsWith("-") && !/^(--output|-o|--config|-c|--env|-e|--table|--cwd)$/.test(all[i - 1] ?? ""));
const exports = r.wrangler.filter((c) => c.argv[0] === "d1" && c.argv[1] === "export");
const content = exports.filter((c) => ["bd-content", "DB"].includes(dbArg(c.argv)) && c.argv.includes("--remote"));
if (content.length === 0) {
  fail(`the run never exported the production content database (wrangler d1 export bd-content --remote); wrangler calls: ${JSON.stringify(r.wrangler.map((c) => c.argv.join(" ")))}`);
}
const other = r.wrangler.filter((c) => c.argv.some((a) => /private|preview/.test(a)) || (c.argv[0] === "d1" && !["bd-content", "DB"].includes(dbArg(c.argv))));
if (other.length) fail(`the run called wrangler on another database: ${other.map((c) => c.argv.join(" ")).join("; ")}`);

if (r.refs.length === 0) fail("the scheduled run pushed nothing to the repository the owner named");
const checkout = join(dir, "checkout");
checkoutNewest(r.repo, r.refs[0], checkout);
const files = readdirSync(checkout, { recursive: true }).map(String);
const topicsFile = files.find((f) => /(^|\/)topics\.(jsonl|json|csv|sql)$/.test(f));
if (!topicsFile) fail(`the pushed export has no topics table: ${files.slice(0, 20).join(", ")}`);
if (!readFileSync(join(checkout, topicsFile), "utf8").includes(r.d1.topicMarker)) {
  fail(`the pushed export's ${topicsFile} does not hold the production content database's topics (marker topic name missing)`);
}

const text = allObjects(r.repo).map((b) => b.toString("latin1")).join("\n");
for (const [k, v] of Object.entries(r.d1.markers)) {
  if (text.includes(v)) fail(`the push holds a value from the private database (${k})`);
}
for (const t of ["subscribers", "sends", "deliveries"]) {
  if (files.some((f) => new RegExp(`(^|/)${t}\\.`).test(f)) || new RegExp(`CREATE TABLE[^(]*\\b${t}\\b`, "i").test(text)) {
    fail(`the push holds the private table ${t}`);
  }
}

console.log(
  `scheduled run of ${r.workflows.join(", ")} exported D1 bd-content (--remote) and pushed ${r.refs[0]} to the repository the owner named, holding the production topics and nothing from bd-private`,
);
