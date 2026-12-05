// Criterion: "Data lives in the user's directory and survives restarts."
//
// The packaged executable runs twice, from two different empty folders,
// with a fresh home folder and no BD_DATA_DIR. The data must land under
// the home folder (not in the folder it was started from), and the run the
// first start recorded must still be in that database after the second
// start, read back from the SQLite file.
import { Database } from "bun:sqlite";
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import { buildExecutable, firstRunDone, start, userEnv, walk } from "./exe.mjs";

function fail(message) {
  throw new Error(message);
}

async function main() {
  const { tmp, exe } = buildExecutable();
  try {
    const home = join(tmp, "home");
    const first = join(tmp, "first");
    const second = join(tmp, "second");
    for (const d of [home, first, second]) mkdirSync(d);
    const env = userEnv(home);

    // First start: wait for the first run to finish, then stop.
    const a = await start([exe], { cwd: first, env });
    let slot;
    try {
      slot = (await firstRunDone(a)).slot;
    } finally {
      await a.stop();
    }
    const leftInCwd = readdirSync(first);
    if (leftInCwd.length > 0) {
      fail(
        `the data went to the folder it was started from (${leftInCwd.join(", ")}), not the user's directory`,
      );
    }
    const dbs = walk(home).filter((p) => p.endsWith(".db"));
    if (dbs.length === 0) fail("no database was written under the user's home folder");

    // Second start, from another folder: the same data must be there.
    const b = await start([exe], { cwd: second, env });
    let health;
    try {
      health = await (await fetch(`${b.pipeline}/health`)).json();
    } finally {
      await b.stop();
    }
    if (health.ok !== true || !health.lastRun) {
      fail(`after the restart /health answered ${JSON.stringify(health)}`);
    }
    if (readdirSync(second).length > 0)
      fail("the second start wrote data into the folder it was started from");
    const after = walk(home).filter((p) => p.endsWith(".db"));
    let kept = null;
    for (const path of after) {
      const db = new Database(path, { readonly: true });
      try {
        const row = db.query("SELECT status FROM runs WHERE slot = ?").get(slot);
        if (row) kept = { path, status: row.status };
      } catch {
        // not the content database
      } finally {
        db.close();
      }
    }
    if (!kept) fail(`the run of slot ${slot} from the first start is gone after the restart`);
    console.log(
      `PASS: data lives under the user's home folder (~/${relative(home, kept.path)}), not the start folder, and the run of slot ${slot} survived a restart from another folder`,
    );
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

try {
  await main();
} catch (err) {
  console.error(`FAIL: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
