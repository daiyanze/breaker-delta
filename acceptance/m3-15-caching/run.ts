/**
 * Helper for check 1 (not a check). Starts the real local site (fixtures,
 * `busy`) and the real local pipeline over a fresh temporary data folder,
 * with fixture sources and the fake model, wired as `apps/local/start.ts`
 * wires them, and runs one full run (the start-up tick).
 *
 * Before the run it requests the board (`/`) from the site over HTTP. The
 * pipeline's purge calls go to the real site; each one is recorded with what
 * the run had written at that moment (steps recorded in `run_steps`, board
 * rows in `wave_points` for the run's slot) and what the site reports it
 * dropped. After each purge the board is requested again, so the next purge
 * has a cached board to drop.
 *
 * Prints one JSON line. Deletes the data folder.
 */
import { Database as SQLite } from "bun:sqlite";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startPipeline } from "../../apps/pipeline/src/local/index.ts";
import { startSite } from "../../apps/web/src/local/index.ts";

interface PurgeRecord {
  slot: string;
  topics: number;
  at: number;
  stepsDone: string[];
  computeFinishedAt: number | null;
  wavePoints: number;
  purged: number | null;
  error: string | null;
}

const dataDir = mkdtempSync(join(tmpdir(), "bd-m3-15-run-"));
const file = join(dataDir, "content.db");
const purges: PurgeRecord[] = [];
let status: string | null = null;
let boardStatus = 0;

function snapshot(slot: string) {
  if (!existsSync(file)) return { stepsDone: [], computeFinishedAt: null, wavePoints: 0 };
  const db = new SQLite(file, { readonly: true });
  try {
    const steps = db
      .query("SELECT step, finished_at AS at FROM run_steps WHERE slot = ? AND status = 'done'")
      .all(slot) as { step: string; at: number }[];
    const wp = db.query("SELECT COUNT(*) AS n FROM wave_points WHERE slot = ?").get(slot) as {
      n: number;
    };
    return {
      stepsDone: steps.map((s) => s.step),
      computeFinishedAt: steps.find((s) => s.step === "compute")?.at ?? null,
      wavePoints: wp.n,
    };
  } finally {
    db.close();
  }
}

const site = startSite({
  port: 0,
  vars: { READ_SOURCE: "fixtures", FIXTURE_SET: "busy" },
  log: () => {},
});
try {
  const board = await fetch(`${site.url}/`);
  boardStatus = board.status;
  await board.arrayBuffer();

  const recording = {
    async purge(request: { slot: string; topicIds: string[] }) {
      const at = Date.now();
      const record: PurgeRecord = {
        slot: request.slot,
        topics: request.topicIds.length,
        at,
        ...snapshot(request.slot),
        purged: null,
        error: null,
      };
      purges.push(record);
      try {
        const result = await site.purge(request);
        record.purged = result.purged;
        return result;
      } catch (err) {
        record.error = err instanceof Error ? err.message : String(err);
        throw err;
      } finally {
        // Cache the board again for the next purge.
        await (await fetch(`${site.url}/`)).arrayBuffer();
      }
    },
  };

  const pipeline = startPipeline({
    dataDir,
    port: 0,
    tickSeconds: 3600,
    vars: { MODEL_DRIVER: "fake" },
    sources: "fixtures",
    site: recording,
    secret: () => undefined,
    log: () => {},
  });
  await pipeline.idle();
  await pipeline.stop();

  const db = new SQLite(file, { readonly: true });
  try {
    const run = db.query("SELECT status FROM runs ORDER BY rowid DESC LIMIT 1").get() as {
      status: string;
    } | null;
    status = run?.status ?? null;
  } finally {
    db.close();
  }
} finally {
  await site.stop();
  rmSync(dataDir, { recursive: true, force: true });
}

process.stdout.write(`${JSON.stringify({ status, boardStatus, purges })}\n`);
process.exit(0);
