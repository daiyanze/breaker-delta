/**
 * Rows written on D1, per step (#449): runs the pipeline `--runs` times
 * (default 24), `--interval` minutes apart (default 60), over the scrubbed
 * fixture sources with the fake model, on a D1 database in the Workers
 * runtime (miniflare, no account), and prints what the runner recorded:
 * per step (`run_steps.rows_written`), per run and in all
 * (`runs.rows_written`, which adds the runner's own records). D1 bills every index entry a
 * statement writes as a row written, and miniflare counts them the same way.
 *
 *   bun scripts/d1-writes.ts [--runs 24] [--interval 60]
 *
 * The fixture sources list the same items with the same heat at every run,
 * so steady-state numbers here are a floor: a real source changes some heats
 * and adds some echoes each run. The first run creates every echo and topic.
 * Fetches nothing, calls no model, and prints counts only (invariant 6).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { createPipeline, pipelineConfig } from "../apps/pipeline/src/core/app.ts";
import { fixtureFetch } from "../apps/pipeline/src/core/fixture-sources.ts";
import { readFixture } from "../apps/pipeline/src/local/server.ts";
import { SettingsSchema } from "../packages/contracts/src/index.ts";
import { d1Database } from "../packages/db/src/d1/index.ts";
import type { Blobs } from "../packages/ports/src/index.ts";

const root = join(import.meta.dir, "..");

/** Split a migration file into statements; D1 runs one statement at a time. */
function statements(sql: string): string[] {
  return sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function memoryBlobs(): Blobs {
  const store = new Map<string, Uint8Array>();
  return {
    async get(key) {
      return store.get(key) ?? null;
    },
    async put(key, body) {
      store.set(key, typeof body === "string" ? new TextEncoder().encode(body) : body);
    },
    async delete(key) {
      store.delete(key);
    },
    async list(prefix) {
      return [...store.keys()].filter((k) => k.startsWith(prefix)).sort();
    },
  };
}

export interface WritesReport {
  /** Per step name, summed over every run. */
  steps: Record<string, number>;
  /** Per run, in order: its slot and the rows its steps wrote. */
  runs: { slot: string; rowsWritten: number }[];
  total: number;
}

export async function measureWrites(runs: number, intervalMinutes: number): Promise<WritesReport> {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: "export default { fetch() { return new Response(null, { status: 404 }); } };",
      d1Databases: ["DB"],
    } as never),
  );
  try {
    const d1 = await mf.getD1Database("DB");
    const migrations = join(root, "packages", "db", "migrations");
    for (const file of readdirSync(migrations)
      .filter((f) => f.endsWith(".sql"))
      .sort()) {
      for (const sql of statements(readFileSync(join(migrations, file), "utf8"))) {
        await d1.prepare(sql).run();
      }
    }
    // The interval is a setting (invariant 9); the run's own clock picks the slot.
    await d1
      .prepare("INSERT INTO settings (id, json, updated_at) VALUES (1, ?1, 0)")
      .bind(JSON.stringify(SettingsSchema.parse({ runIntervalMinutes: intervalMinutes })))
      .run();

    let now = Date.UTC(2026, 10, 20, 5, 7);
    const clock = { now: () => now };
    const pipeline = createPipeline(
      {
        db: d1Database(d1),
        clock,
        blobs: memoryBlobs(),
        fetch: fixtureFetch(readFixture, clock.now),
      },
      pipelineConfig({ MODEL_DRIVER: "fake" }),
    );
    for (let i = 0; i < runs; i++) {
      const tick = await pipeline.tick();
      if (tick.status !== "done") throw new Error(`run ${tick.slot}: ${tick.reason ?? "not run"}`);
      now += intervalMinutes * 60_000;
    }

    const rows = (
      await d1
        .prepare("SELECT step, rows_written AS n FROM run_steps")
        .all<{ step: string; n: number | null }>()
    ).results;
    const steps: Record<string, number> = {};
    for (const { step, n } of rows) steps[step] = (steps[step] ?? 0) + (n ?? 0);
    const perRun = (
      await d1
        .prepare("SELECT slot, rows_written AS rowsWritten FROM runs ORDER BY slot")
        .all<{ slot: string; rowsWritten: number | null }>()
    ).results.map((r) => ({ slot: r.slot, rowsWritten: r.rowsWritten ?? 0 }));
    return { steps, runs: perRun, total: perRun.reduce((sum, r) => sum + r.rowsWritten, 0) };
  } finally {
    await mf.dispose();
  }
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      runs: { type: "string", default: "24" },
      interval: { type: "string", default: "60" },
    },
  });
  const report = await measureWrites(Number(values.runs), Number(values.interval));
  const width = Math.max(...Object.keys(report.steps).map((s) => s.length));
  console.log("rows written per step, all runs:");
  for (const [step, n] of Object.entries(report.steps).sort(([, a], [, b]) => b - a)) {
    console.log(`  ${step.padEnd(width)}  ${n}`);
  }
  console.log("per run:", report.runs.map((r) => r.rowsWritten).join(" "));
  console.log("total:", report.total);
}
