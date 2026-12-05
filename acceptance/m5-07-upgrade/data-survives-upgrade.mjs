// Criterion: "Data survives an upgrade from the previous version."
//
// The real surface, as a user upgrades: the previous version's executable
// (previous.mjs) runs once with a fresh home folder and records a run; it
// is stopped and replaced by the current version's executable
// (`bun run build:local`), started with the same home folder and no
// BD_DATA_DIR. The current version must find the same data in the user's
// data folder, apply its own migrations to it at start-up, still report the
// previous run on /health, show on its site (by name) a topic the previous
// version found (that version's site was still a scaffold), and keep every
// run, echo and topic row the previous version wrote, read back from the
// SQLite file.
import { Database } from "bun:sqlite";
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import {
  buildExecutable,
  firstRunDone,
  root,
  start,
  userEnv,
  walk,
} from "../m5-01-package/exe.mjs";
import { buildPrevious, PREVIOUS } from "./previous.mjs";

function fail(message) {
  throw new Error(message);
}

function escapeHtml(s) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** The one content database under `home`, with a `runs` table. */
function contentDb(home) {
  for (const path of walk(home).filter((p) => p.endsWith(".db"))) {
    const db = new Database(path, { readonly: true });
    try {
      db.query("SELECT 1 FROM runs LIMIT 1").all();
      return path;
    } catch {
      // not the content database
    } finally {
      db.close();
    }
  }
  return null;
}

function snapshot(path) {
  const db = new Database(path, { readonly: true });
  try {
    const ids = (table, key = "id") =>
      new Set(
        db
          .query(`SELECT ${key} AS k FROM ${table}`)
          .all()
          .map((r) => String(r.k)),
      );
    const topic = db
      .query(
        "SELECT slug, name FROM topics WHERE merged_into IS NULL ORDER BY (state = 'up') DESC, created_at LIMIT 1",
      )
      .get();
    return {
      runs: ids("runs", "slot"),
      echoes: ids("echoes"),
      topics: ids("topics"),
      migrations: ids("_migrations", "name"),
      topic,
    };
  } finally {
    db.close();
  }
}

async function topicPage(instance, slug) {
  const res = await fetch(`${instance.site}/topic/${encodeURIComponent(slug)}`);
  return { status: res.status, html: await res.text() };
}

function missing(before, after) {
  return [...before].filter((k) => !after.has(k));
}

async function main() {
  const { tmp, exe } = buildExecutable();
  try {
    let previousExe;
    try {
      previousExe = buildPrevious(tmp);
    } catch (err) {
      throw new Error(`setup: could not build the previous version (${PREVIOUS}): ${err.message}`);
    }
    const home = join(tmp, "home");
    const first = join(tmp, "first");
    const second = join(tmp, "second");
    for (const d of [home, first, second]) mkdirSync(d);
    // The site reads the pipeline's database, not the sample data.
    const env = userEnv(home);
    delete env.READ_SOURCE;
    delete env.FIXTURE_SET;

    // 1. The previous version: one run, then stop.
    const a = await start([previousExe], { cwd: first, env });
    let slot;
    let before;
    try {
      slot = (await firstRunDone(a)).slot;
      const path = contentDb(home);
      if (!path)
        fail("setup: the previous version wrote no content database under the home folder");
      before = snapshot(path);
      if (!before.topic) fail("setup: the previous version's run found no topic");
    } finally {
      await a.stop();
    }
    if (before.echoes.size === 0) fail("setup: the previous version's run stored no echoes");

    // 2. The current version, same home folder, another start folder.
    const b = await start([exe], { cwd: second, env });
    let health;
    let pageAfter;
    let log;
    try {
      health = await (await fetch(`${b.pipeline}/health`)).json();
      pageAfter = await topicPage(b, before.topic.slug);
      log = b.log();
    } finally {
      await b.stop();
    }

    const path = contentDb(home);
    if (!path) fail("after the upgrade there is no content database under the home folder");
    const after = snapshot(path);
    const problems = [];
    if (health.lastRun?.slot !== slot) {
      problems.push(
        `/health no longer reports the previous version's run of ${slot} (${JSON.stringify(health)})`,
      );
    }
    for (const table of ["runs", "echoes", "topics"]) {
      const gone = missing(before[table], after[table]);
      if (gone.length > 0)
        problems.push(`${gone.length} of ${before[table].size} ${table} rows are gone`);
    }
    const wanted = readdirSync(join(root, "packages", "db", "migrations")).filter((n) =>
      n.endsWith(".sql"),
    );
    const notApplied = wanted.filter((n) => !after.migrations.has(n));
    if (notApplied.length > 0) {
      problems.push(`start-up did not apply ${notApplied.join(", ")} to the upgraded database`);
    }
    const name = escapeHtml(before.topic.name);
    if (pageAfter.status !== 200 || !pageAfter.html.includes(name)) {
      problems.push(
        `after the upgrade the site answers ${pageAfter.status} for topic ${before.topic.slug}, which the previous version found, without its name "${before.topic.name}"`,
      );
    }
    if (problems.length > 0) fail(`${problems.join("; ")}\n${log}`);

    const applied = wanted.filter((n) => !before.migrations.has(n)).sort();
    console.log(
      `PASS: after replacing the previous version (${PREVIOUS}) with the current executable, the data in ~/${relative(home, path)} survived: start-up applied ${applied.length} migration(s) (${applied.join(", ") || "none"}), /health still reports the run of ${slot}, all ${before.runs.size} runs, ${before.echoes.size} echoes and ${before.topics.size} topics are kept, and the site shows topic ${before.topic.slug} that the previous version found`,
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
