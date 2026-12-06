/**
 * The traffic drill (M6-03, #98): launch-day traffic on local mode, to show
 * that pages come from the page cache (#70) and that the database is read
 * little while they do.
 *
 *   bun run drill
 *
 * 1. Local mode (`apps/local/start.ts`) runs once on the fixture sources
 *    with the fake model, so the content database holds a real board.
 * 2. The site is served from this process over that database, with a
 *    counter on its database port and its page cache.
 * 3. `DRILL_REQUESTS` page requests (default 400), `DRILL_CONCURRENCY` at a
 *    time (default 25), go to a launch-day mix: mostly the front page, then
 *    topic pages, Changes, the track record, About and the other languages.
 * 4. It prints what it saw and exits 1 when the run is outside the
 *    expectation below.
 *
 * The expectation (`EXPECT`): at least 90% of page requests answered from the
 * cache, and at most 8 database reads per page request on average. A
 * cached page still reads the site's settings first (its cache key depends
 * on them, #70), about 4 reads; a page that renders reads 30 or more.
 *
 * Variables it takes, all optional: `BD_DATA_DIR` (default: a new temporary
 * folder, removed afterwards), `BD_PORT`, `BD_WEB_PORT`, `BD_BRIDGE_PORT`
 * (for the run in step 1; the drill's own site takes `BD_WEB_PORT`).
 */

import { Database as SQLite } from "bun:sqlite";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CONTENT_FILE, readOnlyContent } from "@bd/db/bun";
import type { Database } from "@bd/ports";
import { createPageCache, type PageCache } from "../src/core/cache.ts";
import { handle } from "../src/select.ts";

export const EXPECT = { minHitRatio: 0.9, maxReadsPerPage: 8 } as const;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const REQUESTS = Number(process.env.DRILL_REQUESTS ?? 400);
const CONCURRENCY = Number(process.env.DRILL_CONCURRENCY ?? 25);
const log = (line: string) => console.log(`[drill] ${line}`);

/** Counts every read the site makes on `db`. */
export function countingDatabase(db: Database, counts: { reads: number }): Database {
  return {
    all: (sql, ...p) => {
      counts.reads++;
      return db.all(sql, ...p);
    },
    values: (sql, ...p) => {
      counts.reads++;
      return db.values(sql, ...p);
    },
    first: (sql, ...p) => {
      counts.reads++;
      return db.first(sql, ...p);
    },
    run: (sql, ...p) => db.run(sql, ...p),
    batch: (s) => db.batch(s),
  };
}

/** Counts the page cache's lookups and the ones it answered. */
export function countingCache(cache: PageCache, counts: { gets: number; hits: number }): PageCache {
  return {
    ...cache,
    get(key, maxAgeMs) {
      counts.gets++;
      const found = cache.get(key, maxAgeMs);
      if (found !== null) counts.hits++;
      return found;
    },
  };
}

/** A launch-day mix of `n` paths: mostly the front page, then topics. */
export function trafficMix(n: number, topics: readonly string[]): string[] {
  const steady = ["/changes", "/record", "/about", "/ja", "/zh"];
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = i % 20;
    if (r < 8 || topics.length === 0) out.push("/");
    else if (r < 14) out.push(topics[i % topics.length] ?? "/");
    else out.push(steady[i % steady.length] ?? "/");
  }
  return out;
}

/** Step 1: one run of local mode on the fixtures, until it is done. */
async function fill(dataDir: string): Promise<void> {
  const env = {
    ...process.env,
    BD_DATA_DIR: dataDir,
    BD_SOURCES: "fixtures",
    MODEL_DRIVER: "fake",
    BD_SETUP: "skip",
    BD_PORT: process.env.BD_PORT ?? "18797",
    BD_WEB_PORT: process.env.BD_WEB_PORT ?? "18798",
    BD_BRIDGE_PORT: process.env.BD_BRIDGE_PORT ?? "18799",
  };
  const local = spawn("bun", ["apps/local/start.ts"], { cwd: ROOT, env, stdio: "ignore" });
  try {
    const until = Date.now() + 5 * 60_000;
    while (Date.now() < until) {
      if (runDone(join(dataDir, CONTENT_FILE))) return;
      await Bun.sleep(500);
    }
    throw new Error("local mode did not finish a run in 5 minutes");
  } finally {
    local.kill("SIGINT");
    await Promise.race([new Promise((r) => local.on("exit", r)), Bun.sleep(10_000)]);
  }
}

function runDone(path: string): boolean {
  try {
    const db = new SQLite(path, { readonly: true });
    try {
      return db.query("SELECT 1 FROM runs WHERE status = 'done' LIMIT 1").get() !== null;
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

async function main(): Promise<number> {
  const own = process.env.BD_DATA_DIR === undefined;
  const dataDir = process.env.BD_DATA_DIR ?? mkdtempSync(join(tmpdir(), "bd-drill-"));
  const content = readOnlyContent(dataDir);
  let server: ReturnType<typeof Bun.serve> | null = null;
  try {
    log("filling the database: one local run on the fixture sources");
    await fill(dataDir);

    const counts = { reads: 0, gets: 0, hits: 0 };
    const cache = countingCache(createPageCache(), counts);
    const data = {
      db: () => {
        const db = content.open();
        return db === null ? null : countingDatabase(db, counts);
      },
      clock: { now: Date.now },
      log: () => {},
    };
    server = Bun.serve({
      port: Number(process.env.BD_WEB_PORT ?? 0),
      hostname: "127.0.0.1",
      fetch: (request) => handle(request, {}, data, { cards: null, desk: null }, cache),
    });
    const site = `http://127.0.0.1:${server.port}`;

    const front = await (await fetch(`${site}/`)).text();
    const topics = [
      ...new Set([...front.matchAll(/href="(\/topic\/[^"?#]+)"/g)].map((m) => m[1] ?? "")),
    ];
    log(`${topics.length} topics on the front page`);
    Object.assign(counts, { reads: 0, gets: 0, hits: 0 });

    const paths = trafficMix(REQUESTS, topics);
    const statuses = new Map<number, number>();
    const times: number[] = [];
    let next = 0;
    const worker = async () => {
      while (next < paths.length) {
        const path = paths[next++] ?? "/";
        const t = performance.now();
        const res = await fetch(site + path, { redirect: "manual" });
        await res.arrayBuffer();
        times.push(performance.now() - t);
        statuses.set(res.status, (statuses.get(res.status) ?? 0) + 1);
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));

    times.sort((a, b) => a - b);
    const pct = (p: number) => (times[Math.floor((times.length - 1) * p)] ?? 0).toFixed(1);
    const hitRatio = counts.gets === 0 ? 0 : counts.hits / counts.gets;
    const readsPerPage = counts.reads / paths.length;
    log(`${paths.length} requests, ${CONCURRENCY} at a time`);
    log(`status: ${[...statuses].map(([s, n]) => `${s} x${n}`).join(", ")}`);
    log(`latency: p50 ${pct(0.5)} ms, p95 ${pct(0.95)} ms`);
    log(`cache: ${counts.hits}/${counts.gets} from cache (${(hitRatio * 100).toFixed(1)}%)`);
    log(`database: ${counts.reads} reads, ${readsPerPage.toFixed(2)} per page request`);

    const problems: string[] = [];
    if (hitRatio < EXPECT.minHitRatio)
      problems.push(
        `cache hit ratio ${(hitRatio * 100).toFixed(1)}% < ${EXPECT.minHitRatio * 100}%`,
      );
    if (readsPerPage > EXPECT.maxReadsPerPage)
      problems.push(`${readsPerPage.toFixed(2)} reads per page > ${EXPECT.maxReadsPerPage}`);
    const errors = [...statuses].filter(([s]) => s >= 500).reduce((n, [, c]) => n + c, 0);
    if (errors > 0) problems.push(`${errors} answers with a 5xx status`);
    if (problems.length > 0) {
      log(`outside the expectation: ${problems.join("; ")}`);
      return 1;
    }
    log(
      `within the expectation: >= ${EXPECT.minHitRatio * 100}% from cache, <= ${EXPECT.maxReadsPerPage} reads per page`,
    );
    return 0;
  } finally {
    await server?.stop(true);
    content.close();
    if (own) rmSync(dataDir, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  main().then(
    (code) => process.exit(code),
    (err) => {
      console.error(`[drill] failed: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    },
  );
}
