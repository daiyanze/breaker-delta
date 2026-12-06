// Issue #85's criterion "The content database can be rebuilt from an
// export", for the export the schedule pushes from Cloudflare's data.
//
// Runs the scheduled export workflow with the owner's setup in place
// (sim.ts, as check 1), checks out the newest pushed branch into an empty
// folder, and rebuilds a content database from it with the real
// `bun run restore`.
//
// Proof: the rebuilt database has every table of the stand-in D1 bd-content
// except those the export's allow-list keeps back (scripts/data-export.ts
// LEFT_OUT), each with the same number of rows, the same migrations applied,
// and the marker topic name.
import { execFileSync, spawnSync } from "node:child_process";
import { join } from "node:path";
import { checkoutNewest, describeFailures, fail, failedSteps, requireWorkflow, scratch, sim } from "./lib.mjs";

const dir = scratch();
const r = sim("setup", dir);
requireWorkflow(r);
if (failedSteps(r).length) fail(`the scheduled run failed: ${describeFailures(r)}`);
if (r.refs.length === 0) fail("the scheduled run pushed nothing to rebuild from");

const checkout = join(dir, "checkout");
checkoutNewest(r.repo, r.refs[0], checkout);
const rebuilt = join(dir, "rebuilt");
const rs = spawnSync("bun", ["run", "restore", "--from", checkout, "--data-dir", rebuilt], {
  encoding: "utf8",
  timeout: 300_000,
});
if (rs.status !== 0) fail(`bun run restore exited ${rs.status}: ${`${rs.stdout}${rs.stderr}`.trim().split("\n").slice(-4).join(" | ")}`);

const q = (db, sql) => execFileSync("sqlite3", ["-json", db, sql], { encoding: "utf8" }).trim();
const rows = (db, sql) => JSON.parse(q(db, sql) || "[]");
const tables = (db) => rows(db, "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map((t) => t.name);
const leftOut = JSON.parse(
  execFileSync("bun", ["-e", "import { LEFT_OUT } from './scripts/data-export.ts'; console.log(JSON.stringify(Object.keys(LEFT_OUT)))"], { encoding: "utf8" }).trim(),
);
const src = r.d1.content;
const db = join(rebuilt, "content.db");
const have = new Set(tables(db));
const problems = [];
let compared = 0;
for (const t of tables(src)) {
  if (leftOut.includes(t)) continue;
  if (!have.has(t)) {
    problems.push(`table ${t} missing`);
    continue;
  }
  const a = rows(src, `SELECT count(*) AS n FROM "${t}"`)[0].n;
  const b = rows(db, `SELECT count(*) AS n FROM "${t}"`)[0].n;
  if (a !== b) problems.push(`${t}: ${a} rows in D1, ${b} rebuilt`);
  compared++;
}
const migs = (file, table) => rows(file, `SELECT name FROM "${table}" ORDER BY name`).map((m) => m.name).join(",");
const rebuiltMig = have.has("_migrations") ? migs(db, "_migrations") : have.has("d1_migrations") ? migs(db, "d1_migrations") : "";
if (rebuiltMig !== migs(src, "d1_migrations")) problems.push("the applied migrations differ");
if (rows(db, `SELECT count(*) AS n FROM topics WHERE name = '${r.d1.topicMarker}'`)[0].n !== 1) problems.push("the marker topic is missing");
if (problems.length) fail(`the database rebuilt from the scheduled export differs from D1 bd-content: ${problems.slice(0, 6).join("; ")}`);

console.log(
  `content database rebuilt with bun run restore from the export the schedule pushed (${r.refs[0]}): ${compared} tables with D1 bd-content's row counts, same migrations, marker topic present`,
);
