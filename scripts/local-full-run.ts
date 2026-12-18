/**
 * One full local run end to end (#40): starts the real launcher (`bun run
 * local`, or the built executable) on a fresh data folder with fixture
 * sources and the fake model, waits until its start-up tick has finished,
 * fetches the site's front page, stops it, and reads what the run left in
 * `content.db`. The front page must be the run's, not the placeholder: the
 * site reads the same file (#327).
 *
 * Fixture sources fetch nothing and the fake model calls no provider, so this
 * runs offline and no fetched text reaches the caller (invariant 6). It
 * returns counts and statuses only.
 *
 * Used by `local-full-run.test.ts` (in `bun run check`, with `bun run
 * local`) and by `spike-local.ts` (in `spike-local.yml`, with `bun run local`
 * and with the executable, on Linux, macOS and Windows).
 */
import { Database as SQLite } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { STEP_NAMES } from "../apps/pipeline/src/core/steps.ts";
import { migrate } from "../apps/pipeline/src/local/migrate.ts";

/** The tables the acceptance criterion names (#40). */
export const FULL_RUN_TABLES = ["echoes", "topics", "wave_points", "events"] as const;
export type FullRunTable = (typeof FULL_RUN_TABLES)[number];

export interface FullRunOptions {
  /** The launcher command, e.g. `[process.execPath, "apps/local/start.ts"]` or `[exe]`. */
  command: string[];
  cwd: string;
  /** Extra environment (e.g. a PATH without Bun for the executable). */
  env?: Record<string, string>;
  /** Seconds to wait for the launcher and for its first run. */
  timeoutSeconds?: number;
}

export interface FullRunResult {
  /** The first run's status, or null if none finished in time. */
  status: string | null;
  /** Step name and status, in run order. */
  steps: { step: string; status: string }[];
  counts: Record<FullRunTable, number>;
  /** Event type to count. */
  events: Record<string, number>;
  /** The site's `/` after the run: its status and whether it was the placeholder; null if not fetched. */
  front: { status: number; placeholder: boolean } | null;
}

/** The placeholder page's band (`apps/web/src/core/pages/placeholder.tsx`). */
const PLACEHOLDER_MARK = 'id="band-scaffold"';

interface Health {
  ok: boolean;
  lastRun: { slot: string; status: string } | null;
}

async function stop(proc: ReturnType<typeof Bun.spawn>) {
  if (process.platform === "win32") {
    await Bun.spawn(["taskkill", "/pid", String(proc.pid), "/T", "/F"]).exited;
  } else {
    proc.kill("SIGINT");
  }
  await Promise.race([proc.exited, Bun.sleep(15_000)]);
}

interface Urls {
  pipeline: string;
  site: string;
}

/** Reads the launcher's stdout until it prints the pipeline and site URLs; keeps draining after. */
async function launcherUrls(stdout: ReadableStream<Uint8Array>, output: string[]) {
  const decoder = new TextDecoder();
  let resolveUrl: (urls: Urls | null) => void = () => {};
  const url = new Promise<Urls | null>((r) => {
    resolveUrl = r;
  });
  (async () => {
    let buffered = "";
    for await (const chunk of stdout) {
      buffered += decoder.decode(chunk, { stream: true });
      const match = /\[local\] pipeline (http:\/\/\S+?), site (http:\/\/\S+?),/.exec(buffered);
      if (match?.[1] && match[2]) resolveUrl({ pipeline: match[1], site: match[2] });
    }
    output.push(buffered);
    resolveUrl(null);
  })();
  return url;
}

export async function fullRun(options: FullRunOptions): Promise<FullRunResult> {
  const timeout = options.timeoutSeconds ?? 120;
  const dataDir = mkdtempSync(join(tmpdir(), "bd-full-run-"));
  // The fixtures form waves under v2 only (ADR 0038; see the seed's comment).
  // Stored settings are parsed over the defaults, so one key is enough; no
  // package import (the `downloaded` job of spike-local.yml installs nothing).
  {
    const sqlite = new SQLite(join(dataDir, "content.db"), { create: true });
    migrate(sqlite);
    sqlite.run("INSERT INTO settings (id, json, updated_at) VALUES (1, ?1, ?2)", [
      JSON.stringify({ waveAlgorithm: "v2" }),
      Date.now(),
    ]);
    sqlite.close();
  }
  const output: string[] = [];
  const proc = Bun.spawn(options.command, {
    cwd: options.cwd,
    env: {
      ...process.env,
      ...options.env,
      // Port 0: the launcher picks free ports and prints the URLs.
      BD_PORT: "0",
      BD_WEB_PORT: "0",
      BD_DATA_DIR: dataDir,
      // The start-up tick only.
      BD_TICK_SECONDS: "3600",
      // Run at start, without waiting for the desk's first-run setup (#153).
      BD_SETUP: "skip",
      BD_SOURCES: "fixtures",
      MODEL_DRIVER: "fake",
    },
    stdout: "pipe",
    stderr: "inherit",
  });
  let status: string | null = null;
  let front: FullRunResult["front"] = null;
  try {
    const urls = await Promise.race([
      launcherUrls(proc.stdout, output),
      Bun.sleep(timeout * 1000).then(() => null),
    ]);
    if (urls === null) throw new Error(`the launcher printed no URLs: ${output.join("")}`);
    for (let i = 0; i < timeout && status === null; i++) {
      const health = (await fetch(`${urls.pipeline}/health`)
        .then((r) => r.json())
        .catch(() => null)) as Health | null;
      const run = health?.lastRun;
      if (run && run.status !== "running") status = run.status;
      else await Bun.sleep(1000);
    }
    // Status and a mark only: the page is not kept (invariant 6).
    const res = await fetch(`${urls.site}/`, { headers: { "accept-language": "en" } }).catch(
      () => null,
    );
    if (res)
      front = { status: res.status, placeholder: (await res.text()).includes(PLACEHOLDER_MARK) };
  } finally {
    await stop(proc);
  }

  const db = new SQLite(join(dataDir, "content.db"), { readonly: true });
  try {
    const count = (table: FullRunTable) =>
      (db.query(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
    const counts = Object.fromEntries(FULL_RUN_TABLES.map((t) => [t, count(t)])) as Record<
      FullRunTable,
      number
    >;
    const steps = db
      .query("SELECT step, status FROM run_steps ORDER BY rowid")
      .all() as FullRunResult["steps"];
    const events = Object.fromEntries(
      (
        db.query("SELECT type, COUNT(*) AS n FROM events GROUP BY type").all() as {
          type: string;
          n: number;
        }[]
      ).map((r) => [r.type, r.n]),
    );
    return { status, steps, counts, events, front };
  } finally {
    db.close();
    try {
      rmSync(dataDir, { recursive: true, force: true });
    } catch {
      // A file may still be held on Windows; the temp dir is cleaned by the OS.
    }
  }
}

/** Why a result is not one full run, or null when it is. */
export function fullRunProblem(result: FullRunResult): string | null {
  if (result.status !== "done") return `run status ${result.status ?? "none"}, not done`;
  const notDone = result.steps.filter((s) => s.status !== "done");
  if (result.steps.length === 0 || notDone.length > 0) {
    return `steps not done: ${JSON.stringify(result.steps)}`;
  }
  const ran = result.steps.map((s) => s.step).join(",");
  if (ran !== STEP_NAMES.join(",")) return `steps ran ${ran}, not ${STEP_NAMES.join(",")}`;
  const empty = FULL_RUN_TABLES.filter((t) => result.counts[t] === 0);
  if (empty.length > 0) return `no rows in ${empty.join(", ")}`;
  if (result.front === null) return "the site's front page was not fetched";
  if (result.front.status !== 200) return `the site's front page is ${result.front.status}`;
  if (result.front.placeholder) return "the site's front page is the placeholder, not the run";
  return null;
}
