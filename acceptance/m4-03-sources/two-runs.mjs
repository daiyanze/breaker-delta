// Helper (not a check), run with Bun: the pipeline as local mode builds it
// (`createPipeline` with every step, the launch groups and their adapters,
// the recorded fixtures, the fake model) on a fresh migrated SQLite database
// in memory, with a clock this file moves. Nothing real is fetched; blobs go
// to a temporary folder that is removed at the end.
//
// 1. Run one slot.
// 2. Pick a group that run fetched and that is due every run
//    (`minIntervalMinutes` 0), and switch it off where the site already reads
//    the switch: `source_groups.enabled = 0`, the stored value the sources
//    page shows as "off".
// 3. Run the next slot, an hour later.
//
// Prints JSON: the group switched off, the URLs its adapter fetches, every
// URL fetched in the second run, and both runs' `scan_results` rows.
import { Database as SQLite } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPipeline, pipelineConfig } from "../../apps/pipeline/src/core/app.ts";
import { fixtureFetch } from "../../apps/pipeline/src/core/fixture-sources.ts";
import { directoryBlobs } from "../../apps/pipeline/src/local/blobs.ts";
import { migrate } from "../../apps/pipeline/src/local/migrate.ts";
import { readFixture } from "../../apps/pipeline/src/local/server.ts";
import { ADAPTERS } from "../../apps/pipeline/src/sources/adapters/index.ts";
import { LAUNCH_GROUPS } from "../../apps/pipeline/src/sources/launch-groups.ts";
import { sqliteDatabase } from "../../packages/db/src/bun/index.ts";

const HOUR = 3_600_000;
const dir = mkdtempSync(join(tmpdir(), "bd-m4-03-"));
try {
  const sqlite = new SQLite(":memory:");
  migrate(sqlite);
  let now = Date.UTC(2026, 11, 1, 9, 7);
  const clock = { now: () => now };
  const fixtures = fixtureFetch(readFixture, clock.now);
  let fetched = [];
  const fetchSpy = (input, init) => {
    fetched.push(input instanceof Request ? input.url : String(input));
    return fixtures(input, init);
  };
  const pipeline = createPipeline(
    {
      db: sqliteDatabase(sqlite),
      clock,
      blobs: directoryBlobs(dir),
      fetch: fetchSpy,
      modelFetch: async () => new Response("no network", { status: 503 }),
    },
    pipelineConfig({ MODEL_DRIVER: "fake" }),
  );
  const rows = (slot) =>
    sqlite.query("SELECT group_id AS id, ok FROM scan_results WHERE slot = ?").all(slot);

  const first = await pipeline.tick();
  const firstRows = rows(first.slot);
  const okFirst = new Set(firstRows.filter((r) => r.ok).map((r) => r.id));
  const everyRun = LAUNCH_GROUPS.filter(
    (g) => g.minIntervalMinutes === 0 && ADAPTERS[g.id] && okFirst.has(g.id),
  );
  const off = everyRun[0];
  if (!off) {
    console.log(JSON.stringify({ error: "the first run fetched no every-run group", first }));
  } else {
    sqlite
      .query(
        `INSERT INTO source_groups (id, name, layer, enabled, min_interval_minutes)
         VALUES (?1, ?2, 1, 0, 0)
         ON CONFLICT(id) DO UPDATE SET enabled = 0`,
      )
      .run(off.id, off.name);

    now += HOUR;
    fetched = [];
    const second = await pipeline.tick();
    console.log(
      JSON.stringify({
        off: off.id,
        control: everyRun.slice(1).map((g) => g.id),
        offUrls: ADAPTERS[off.id].urls(off, now),
        first: { ...first, rows: firstRows },
        second: { ...second, rows: rows(second.slot) },
        fetched,
      }),
    );
  }
  sqlite.close();
} finally {
  rmSync(dir, { recursive: true, force: true });
}
