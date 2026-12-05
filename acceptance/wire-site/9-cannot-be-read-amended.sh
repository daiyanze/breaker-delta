#!/usr/bin/env bash
# Criterion 3 as the owner changed it (2026-12-05, "#327选方案1"): #67's site
# files stay, so /robots.txt is no longer one of the 404s over a database that
# cannot be read. The rest of criterion 3 is unchanged.
set -uo pipefail
. acceptance/wire-site/lib.sh
ROOT="$(pwd -P)"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/wire-site-9-XXXXXX")"
trap 'rm -rf "$TMP"' EXIT
AMENDED="$TMP/amended-cannot-be-read.test.ts"
# The behaviour test, written here so that the check is one locked file.
cat >"$AMENDED.in" <<'BEHAVIOUR'
/**
 * Acceptance behaviour for criterion 3 of wire-site as the owner changed it
 * on 2026-12-05 ("#327选方案1"): #67's site files stay, so `/robots.txt` is
 * dropped from the paths that must be 404 over a database that cannot be
 * read. Everything else of criterion 3 is as the request says. Written
 * against ADR 0021's contract: `startSite({ dataDir })`,
 * `handle(request, vars, data?)` with `data = { db, clock }`, and the log
 * line `[site] cannot read the database: <class> <code>`. Written at run time by
 * check 9 to a temporary folder; `__ROOT__` is the repository root.
 */
import { Database as SQLite } from "bun:sqlite";
import { afterAll, describe, expect, mock, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { migrate } from "__ROOT__/apps/pipeline/src/local/migrate.ts";
import { startSite } from "__ROOT__/apps/web/src/local/server.ts";
import { handle } from "__ROOT__/apps/web/src/select.ts";
import { sqliteDatabase } from "__ROOT__/packages/db/src/bun/index.ts";

const FRESH = "No waves yet.";
const LOG_PREFIX = "[site] cannot read the database: ";

/** A page holds `text`; the failure names the text, not the whole page. */
function holds(page: string, text: string): void {
  if (!page.includes(text))
    throw new Error(`the page does not hold "${text}": ${page.slice(0, 160)}`);
}
/** A page does not hold `text`. */
function lacks(page: string, text: string): void {
  if (page.includes(text)) throw new Error(`the page holds "${text}"`);
}

// biome-ignore lint/suspicious/noExplicitAny: the site's options change shape in this request
type Any = any;

const temps: string[] = [];
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "wire-site-"));
  temps.push(dir);
  return dir;
}

/** A migrated content database at `path`, as the pipeline's first start leaves it. */
function migratedFile(path: string): void {
  const sqlite = new SQLite(path, { create: true });
  migrate(sqlite);
  sqlite.close();
}

/** Every line the site logs, through its `log` option or the console. */
function captureLogs() {
  const lines: string[] = [];
  const saved = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  const push = (...args: unknown[]) => {
    lines.push(args.map(String).join(" "));
  };
  console.log = push;
  console.error = push;
  console.warn = push;
  console.info = push;
  return {
    lines,
    log: (line: string) => lines.push(line),
    restore() {
      Object.assign(console, saved);
    },
  };
}

/** Paths this process holds open (lsof); null where lsof cannot tell. */
function openPaths(): string[] | null {
  if (process.platform === "win32") return null;
  const r = Bun.spawnSync(["lsof", "-n", "-P", "-p", String(process.pid), "-Fn"]);
  if (r.exitCode !== 0 && r.stdout.length === 0) return null;
  return r.stdout
    .toString()
    .split("\n")
    .filter((l) => l.startsWith("n"))
    .map((l) => l.slice(1));
}
/** Whether this process holds the content file of `dataDir` open. */
function holdsContent(dataDir: string): boolean | null {
  const paths = openPaths();
  if (paths === null) return null;
  return paths.some((p) => p.includes(basename(dataDir)) && p.includes("content.db"));
}

const startLocal = (vars: Record<string, string>, dataDir: string, log?: (l: string) => void) =>
  (startSite as unknown as (o: Any) => { url: string; stop(): Promise<void> })({
    port: 0,
    vars,
    dataDir,
    ...(log ? { log } : {}),
  });

const get = (base: string, path: string) =>
  fetch(`${base}${path}`, { headers: { "accept-language": "en" }, redirect: "manual" });

// ----------------------------------------------------------- cannot be read

interface Broken {
  name: string;
  make(path: string): void;
  logged: string;
  /** Replaced by a database, `/` is 200 with no restart. */
  heals: boolean;
}
const BROKEN: Broken[] = [
  {
    name: "a file with no tables",
    make(path) {
      const s = new SQLite(path, { create: true });
      s.exec("PRAGMA user_version = 7");
      s.close();
    },
    logged: "SQLiteError SQLITE_ERROR",
    heals: false,
  },
  {
    name: "stored settings the schema refuses",
    make(path) {
      migratedFile(path);
      const s = new SQLite(path);
      s.run("DELETE FROM settings");
      s.run("INSERT INTO settings (id, json, updated_at) VALUES (1, ?, 0)", [
        JSON.stringify({ classifiedsShown: -40, timeZone: "Nowhere/Never" }),
      ]);
      s.close();
    },
    logged: "ZodError no code",
    heals: false,
  },
  {
    name: "a file that is not a database",
    make(path) {
      writeFileSync(path, "this is not a database. ".repeat(400));
    },
    logged: "SQLiteError SQLITE_NOTADB",
    heals: true,
  },
  {
    name: "a directory named content.db",
    make(path) {
      mkdirSync(path);
    },
    logged: "SQLiteError SQLITE_CANTOPEN",
    heals: true,
  },
];

describe("cannot be read, as amended", () => {
  for (const broken of BROKEN) {
    test(`${broken.name}: a plain 500 for pages, one log line, the rest as usual`, async () => {
      const dataDir = tempDir();
      const file = join(dataDir, "content.db");
      broken.make(file);
      const logs = captureLogs();
      const site = startLocal({}, dataDir, logs.log);
      try {
        // Paths with no language and no route, and /health: the file is not opened.
        // `/robots.txt` is a site file of #67 (owner, 2026-12-05) and is not asked here.
        expect((await get(site.url, "/health")).status).toBe(200);
        for (const path of ["/nope", "/favicon.ico"]) {
          expect((await get(site.url, path)).status).toBe(404);
        }
        expect(logs.lines).toEqual([]);
        const held = holdsContent(dataDir);
        if (held !== null) expect(held).toBe(false);

        const res = await get(site.url, "/");
        expect(res.status).toBe(500);
        expect(res.headers.get("content-type") ?? "").toStartWith("text/plain");
        holds(res.headers.get("cache-control") ?? "", "no-store");
        const body = await res.text();
        lacks(body.toLowerCase(), "select");
        lacks(body, dataDir);
        lacks(body, "content.db");
        expect(body).not.toMatch(/\n\s+at |\.tsx?:\d+/);
        const said = logs.lines.filter((l) => l.includes("cannot read"));
        expect(said).toEqual([`${LOG_PREFIX}${broken.logged}`]);

        expect((await get(site.url, "/zh/nope")).status).toBe(500);

        if (broken.heals) {
          rmSync(file, { recursive: true, force: true });
          migratedFile(file);
          const healed = await get(site.url, "/");
          expect(healed.status).toBe(200);
          holds(await healed.text(), FRESH);
        }
      } finally {
        logs.restore();
        await site.stop();
      }

      const fixtures = startLocal({ READ_SOURCE: "fixtures" }, tempDirWith(broken));
      try {
        expect((await get(fixtures.url, "/")).status).toBe(200);
        expect((await get(fixtures.url, "/health")).status).toBe(200);
        expect((await get(fixtures.url, "/nope")).status).toBe(404);
      } finally {
        await fixtures.stop();
      }
    });
  }

  test("a route's own TypeError over a readable database is thrown on, with no such log line", async () => {
    const dataDir = tempDir();
    const file = join(dataDir, "content.db");
    migratedFile(file);
    const sqlite = new SQLite(file, { readonly: true });
    // Loaded after select.ts, as the app loads it (routes.ts alone is an import cycle).
    const { ROUTES } = await import("__ROOT__/apps/web/src/core/routes.ts");
    const route = ROUTES[0] as Any;
    const original = route.handle;
    const planted = new TypeError("planted by the acceptance test");
    route.handle = () => {
      throw planted;
    };
    const logs = captureLogs();
    try {
      const data = { db: () => sqliteDatabase(sqlite), clock: { now: () => Date.now() } };
      const answer = (handle as Any)(new Request("http://bd.test/"), {}, data);
      await expect(answer).rejects.toBe(planted);
      expect(logs.lines.filter((l) => l.includes("cannot read"))).toEqual([]);
    } finally {
      logs.restore();
      route.handle = original;
      sqlite.close();
    }
  });

  test("the Worker: a DB whose every call rejects is a plain 500 and logs Error no code", async () => {
    const worker = await loadWorker();
    const fail = () => Promise.reject(new Error("the binding is down"));
    const statement: Any = {
      bind: () => statement,
      all: fail,
      first: fail,
      run: fail,
      raw: fail,
    };
    const DB = { prepare: () => statement, batch: fail, exec: fail, dump: fail };
    const logs = captureLogs();
    try {
      const res = await worker.fetch(new Request("https://bd.test/"), { DB });
      expect(res.status).toBe(500);
      expect(res.headers.get("content-type") ?? "").toStartWith("text/plain");
      holds(res.headers.get("cache-control") ?? "", "no-store");
      const body = await res.text();
      lacks(body.toLowerCase(), "select");
      expect(body).not.toMatch(/\n\s+at |\.tsx?:\d+/);
      expect(logs.lines.filter((l) => l.includes("cannot read"))).toEqual([
        `${LOG_PREFIX}Error no code`,
      ]);
      expect((await worker.fetch(new Request("https://bd.test/health"), { DB })).status).toBe(200);
      expect((await worker.fetch(new Request("https://bd.test/nope"), { DB })).status).toBe(404);
    } finally {
      logs.restore();
    }
  });
});

/** A fresh folder holding the same broken content file. */
function tempDirWith(broken: Broken): string {
  const dir = tempDir();
  broken.make(join(dir, "content.db"));
  return dir;
}

// ------------------------------------------------------- the Worker and D1

let workerModule: Any = null;
async function loadWorker(): Promise<Any> {
  if (workerModule) return workerModule;
  // `cloudflare:workers` exists only in the Workers runtime.
  mock.module("cloudflare:workers", () => ({
    WorkerEntrypoint: class {
      constructor(
        readonly ctx: unknown,
        readonly env: unknown,
      ) {}
    },
  }));
  workerModule = (await import("__ROOT__/apps/web/src/cloudflare/worker.ts")).default;
  return workerModule;
}
BEHAVIOUR
ROOT_ESC="$(printf '%s' "$ROOT" | sed 's/[&|\\]/\\&/g')"
sed "s|__ROOT__|$ROOT_ESC|g" "$AMENDED.in" >"$AMENDED"
if ! out="$(bun test "$AMENDED" -t "cannot be read, as amended" --timeout 200000 2>&1)"; then
  echo "$out" | grep -vE '^\s*$' | tail -40 >&2
  echo "FAIL: acceptance behaviour \"cannot be read, as amended\"" >&2
  exit 1
fi
if ! grep -Eq '^ *6 pass' <<<"$out" || ! grep -Eq '^ *0 fail' <<<"$out"; then
  echo "$out" | tail -15 >&2
  echo "FAIL: acceptance behaviour \"cannot be read, as amended\": want 6 passing tests" >&2
  exit 1
fi
writer_test apps/web/src/local/server.test.ts "cannot be read" 1
if ! grep -q 'no code' apps/web/src/cloudflare/worker.test.ts; then
  echo "FAIL: worker.test.ts has no case for a DB whose every call rejects (Error no code)" >&2
  exit 1
fi
echo "PASS: over no tables, refused settings, not a database and a directory, / and /zh/nope are a plain no-store 500 with no SQL, path or stack and one log line (SQLITE_ERROR, ZodError no code, SQLITE_NOTADB, SQLITE_CANTOPEN); /health 200, /nope and /favicon.ico 404 with no log and the file unopened (/robots.txt left to #67, owner 2026-12-05); fixtures unaffected; a replaced file heals with no restart; a route's TypeError is thrown on; the Worker over a rejecting DB logs Error no code; server.test.ts -t \"cannot be read\" passes"
