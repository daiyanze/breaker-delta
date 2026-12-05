/**
 * Acceptance behaviour for wiring the site to the content database (ADR 0021,
 * section 7), written against the ADR's contract, not against the writer's
 * code. Not named `*.test.ts`, so `bun test` from the root does not pick it
 * up; the numbered checks run it by path, one describe each.
 *
 * What the ADR fixes and these tests lean on: `startSite({ dataDir })`,
 * `handle(request, vars, data?)` with `data = { db, clock }`, the log line
 * `[site] cannot read the database: <class> <code>`, and the launcher's
 * start line `[local] pipeline <url>, site <url>, data in <dir>`.
 */
import { Database as SQLite } from "bun:sqlite";
import { afterAll, describe, expect, mock, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { changeSettings } from "../../apps/pipeline/src/core/settings.ts";
import { migrate } from "../../apps/pipeline/src/local/migrate.ts";
import { LAUNCH_GROUPS } from "../../apps/pipeline/src/sources/launch-groups.ts";
import { startSite } from "../../apps/web/src/local/server.ts";
import { createDatabaseReadQueries } from "../../apps/web/src/queries/index.ts";
import { handle } from "../../apps/web/src/select.ts";
import { sqliteDatabase } from "../../packages/db/src/bun/index.ts";
import { d1Database } from "../../packages/db/src/d1/index.ts";
import { drizzleOver } from "../../packages/db/src/index.ts";
import { readContractChecks } from "../../packages/fixtures/src/contract.ts";

const root = join(import.meta.dir, "..", "..");
const NOTES = ["Fixture data.", "示例数据。", "サンプルデータです。"];
const SCAFFOLD = "2.0 scaffold";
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

// ------------------------------------------------------------- the launcher

/** A zone in which it is day now (P20): no edition near midnight has classifieds. */
function dayZone(): string {
  const zones = ["Asia/Tokyo", "America/Los_Angeles"];
  const minutes = (tz: string) => {
    const [h, m] = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .format(new Date())
      .split(":")
      .map(Number);
    return (h ?? 0) * 60 + (m ?? 0);
  };
  // With room for the run itself, then the criterion's own bounds.
  const roomy = zones.find((tz) => minutes(tz) >= 3 * 60 && minutes(tz) < 20 * 60 + 30);
  const any = zones.find((tz) => minutes(tz) >= 3 * 60 && minutes(tz) < 21 * 60);
  const tz = roomy ?? any;
  if (!tz) throw new Error("no zone in which it is between 03:00 and 20:59");
  return tz;
}

const writer = (path: string) => {
  const sqlite = new SQLite(path);
  sqlite.exec("PRAGMA busy_timeout = 10000");
  return sqlite;
};

const boxes = (html: string) => html.split('<a class="ClassifiedAd"').length - 1;

describe("the launcher's site reads the content database", () => {
  test("after the first run: the run, not the placeholder or the fixture note; the waves' pages; the settings", async () => {
    const tz = dayZone();
    const dataDir = tempDir();
    const file = join(dataDir, "content.db");
    {
      const sqlite = new SQLite(file, { create: true });
      migrate(sqlite);
      await changeSettings(drizzleOver(sqliteDatabase(sqlite)), Date.now(), { timeZone: tz });
      sqlite.close();
    }
    const env: Record<string, string | undefined> = {
      ...process.env,
      BD_PORT: "0",
      BD_WEB_PORT: "0",
      BD_DATA_DIR: dataDir,
      BD_TICK_SECONDS: "3600",
      BD_SOURCES: "fixtures",
      MODEL_DRIVER: "fake",
    };
    delete env.READ_SOURCE;
    delete env.FIXTURE_SET;
    const proc = Bun.spawn([process.execPath, join(root, "apps", "local", "start.ts")], {
      cwd: root,
      env,
      stdout: "pipe",
      stderr: "pipe",
    });
    try {
      let out = "";
      let urls: { pipeline: string; site: string } | null = null;
      const reader = proc.stdout.getReader();
      const deadline = Date.now() + 60_000;
      while (urls === null && Date.now() < deadline) {
        const chunk = await Promise.race([reader.read(), Bun.sleep(1000).then(() => null)]);
        if (chunk?.done) break;
        if (chunk?.value) out += new TextDecoder().decode(chunk.value);
        const m = out.match(/\[local\] pipeline (http:\/\/\S+), site (http:\/\/\S+), data in /);
        if (m?.[1] && m[2]) urls = { pipeline: m[1], site: m[2] };
      }
      reader.releaseLock();
      if (urls === null) throw new Error(`the launcher printed no start line: ${out}`);
      let status: string | null = null;
      for (let i = 0; i < 90 && status === null; i++) {
        const h = (await fetch(`${urls.pipeline}/health`)
          .then((r) => r.json())
          .catch(() => null)) as { lastRun: { status: string } | null } | null;
        if (h?.lastRun && h.lastRun.status !== "running") status = h.lastRun.status;
        else await Bun.sleep(1000);
      }
      expect(status).toBe("done");

      const front = await get(urls.site, "/");
      expect(front.status).toBe(200);
      const html = await front.text();
      lacks(html, SCAFFOLD);
      for (const path of ["/zh/", "/ja/"]) {
        const res = await get(urls.site, path);
        expect(res.status).toBe(200);
        const body = await res.text();
        for (const note of NOTES) lacks(body, note);
      }
      for (const note of NOTES) lacks(html, note);

      const reading = new SQLite(file, { readonly: true });
      const ids = (sql: string) =>
        reading
          .query(sql)
          .values()
          .map(([v]) => String(v));
      const up = ids("SELECT slug FROM topics WHERE state = 'up'").sort();
      const linked = [
        ...new Set([...html.matchAll(/href="\/topic\/([^"/?#]+)"/g)].map((m) => m[1] as string)),
      ].sort();
      expect(up.length).toBeGreaterThan(0);
      expect(linked).toEqual(up);
      for (const slug of linked) {
        expect((await get(urls.site, `/topic/${slug}`)).status).toBe(200);
      }

      // The query layer over the same file passes every contract check.
      const q = createDatabaseReadQueries({
        db: sqliteDatabase(reading),
        clock: { now: () => Date.now() },
        writerOutsideSettings: true,
      } as Any);
      const stored = JSON.parse(String(ids("SELECT json FROM settings")[0] ?? "{}"));
      const slugs = ids("SELECT slug FROM topics WHERE state <> 'echo'");
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
      const probes = {
        editionDays: stored.editionDays ?? 7,
        slots: ids("SELECT slot FROM runs WHERE status = 'done'"),
        days: [today],
        slugs,
        groupIds: ids("SELECT id FROM source_groups"),
        queries: ["a"],
        shareCards: slugs.flatMap((slug) =>
          (["en", "zh", "ja"] as const).map((lang) => ({ kind: "topic" as const, slug, lang })),
        ),
      };
      for (const check of readContractChecks(q, probes)) {
        const value = await check.run();
        expect(check.schema.parse(value)).toEqual(value);
      }
      const list = await q.sources();
      expect(list.groups.map((g: Any) => [g.id, g.name]).sort()).toEqual(
        LAUNCH_GROUPS.map((g) => [g.id, g.name]).sort(),
      );
      for (const g of LAUNCH_GROUPS) expect(await q.source(g.id)).not.toBeNull();
      reading.close();

      // The display limits and the name are read per request.
      const before = boxes(html);
      expect(before).toBeGreaterThan(3);
      const w = writer(file);
      await changeSettings(drizzleOver(sqliteDatabase(w)), Date.now(), { classifiedsShown: 2 });
      expect(boxes(await (await get(urls.site, "/")).text())).toBe(3);
      await changeSettings(drizzleOver(sqliteDatabase(w)), Date.now(), {
        siteName: "Wirecheck Gazette",
      });
      w.close();
      const titled = await (await get(urls.site, "/")).text();
      holds(titled.match(/<title>([^<]*)<\/title>/)?.[1] ?? "", "Wirecheck Gazette");
    } finally {
      proc.kill("SIGINT");
      await Promise.race([proc.exited, Bun.sleep(15_000)]);
      if (proc.exitCode === null) proc.kill("SIGKILL");
    }
  }, 180_000);
});

// ------------------------------------------------------- before the pipeline

describe("before the pipeline", () => {
  test("no file: the placeholder, and the folder stays empty", async () => {
    const dataDir = tempDir();
    const site = startLocal({}, dataDir);
    try {
      const res = await get(site.url, "/");
      expect(res.status).toBe(200);
      holds(await res.text(), SCAFFOLD);
      await get(site.url, "/zh/");
      await get(site.url, "/topic/x");
      expect(readdirSync(dataDir)).toEqual([]);
    } finally {
      await site.stop();
    }
    expect(readdirSync(dataDir)).toEqual([]);
  });

  test("an empty migrated file: the fresh page with no note in any language; stop() closes the file", async () => {
    const dataDir = tempDir();
    migratedFile(join(dataDir, "content.db"));
    const site = startLocal({}, dataDir);
    let stopped = false;
    try {
      const front = await get(site.url, "/");
      expect(front.status).toBe(200);
      const html = await front.text();
      lacks(html, SCAFFOLD);
      holds(html, FRESH);
      for (const note of NOTES) lacks(html, note);
      for (const path of ["/zh/", "/ja/"]) {
        const res = await get(site.url, path);
        expect(res.status).toBe(200);
        const body = await res.text();
        lacks(body, SCAFFOLD);
        for (const note of NOTES) lacks(body, note);
      }
      const held = holdsContent(dataDir);
      if (held !== null) expect(held).toBe(true);
      await site.stop();
      stopped = true;
      const after = holdsContent(dataDir);
      if (after !== null) expect(after).toBe(false);
    } finally {
      if (!stopped) await site.stop();
    }
  });

  test("READ_SOURCE=fixtures with a dataDir: the fixture set, with the note in each language", async () => {
    for (const withFile of [false, true]) {
      const dataDir = tempDir();
      if (withFile) migratedFile(join(dataDir, "content.db"));
      const site = startLocal({ READ_SOURCE: "fixtures" }, dataDir);
      try {
        const en = await (await get(site.url, "/")).text();
        holds(en, "The 14:00 edition");
        holds(en, NOTES[0] as string);
        holds(await (await get(site.url, "/zh/")).text(), NOTES[1] as string);
        holds(await (await get(site.url, "/ja/")).text(), NOTES[2] as string);
      } finally {
        await site.stop();
      }
    }
  });
});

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

describe("cannot be read", () => {
  for (const broken of BROKEN) {
    test(`${broken.name}: a plain 500 for pages, one log line, the rest as usual`, async () => {
      const dataDir = tempDir();
      const file = join(dataDir, "content.db");
      broken.make(file);
      const logs = captureLogs();
      const site = startLocal({}, dataDir, logs.log);
      try {
        // Paths with no language and no route, and /health: the file is not opened.
        expect((await get(site.url, "/health")).status).toBe(200);
        for (const path of ["/nope", "/favicon.ico", "/robots.txt"]) {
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
    const { ROUTES } = await import("../../apps/web/src/core/routes.ts");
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
  workerModule = (await import("../../apps/web/src/cloudflare/worker.ts")).default;
  return workerModule;
}

function statements(sql: string): string[] {
  return sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

describe("the database on the Worker", () => {
  test("with DB bound the page is from SELECTs sent to it; without, the placeholder; with fixtures, none sent", async () => {
    const worker = await loadWorker();
    const mf = new Miniflare(
      convertV4MiniflareOptions({
        modules: true,
        script: "export default { fetch() { return new Response('ok'); } };",
        compatibilityDate: "2026-11-01",
        d1Databases: ["DB"],
      }),
    );
    try {
      const d1 = await mf.getD1Database("DB");
      const dir = join(root, "packages", "db", "migrations");
      for (const f of readdirSync(dir)
        .filter((n) => n.endsWith(".sql"))
        .sort()) {
        for (const sql of statements(readFileSync(join(dir, f), "utf8"))) {
          await d1.prepare(sql).run();
        }
      }
      // Sanity: the adapter works over the binding.
      expect(d1Database(d1 as Any)).toBeTruthy();
      const sent: string[] = [];
      const DB = {
        prepare(sql: string) {
          sent.push(sql);
          return d1.prepare(sql);
        },
        batch: (s: Any) => d1.batch(s),
        exec: (s: string) => {
          sent.push(s);
          return d1.exec(s);
        },
        dump: () => d1.dump(),
      };

      const bound = await worker.fetch(new Request("https://bd.test/"), { DB });
      expect(bound.status).toBe(200);
      const page = await bound.text();
      lacks(page, SCAFFOLD);
      holds(page, FRESH);
      expect(sent.length).toBeGreaterThan(0);
      for (const sql of sent) expect(sql).toMatch(/^\s*select\b/i);

      const none = await worker.fetch(new Request("https://bd.test/"), {});
      holds(await none.text(), SCAFFOLD);

      sent.length = 0;
      const fixtures = await worker.fetch(new Request("https://bd.test/"), {
        DB,
        READ_SOURCE: "fixtures",
      });
      holds(await fixtures.text(), NOTES[0] as string);
      expect(sent).toEqual([]);
    } finally {
      await mf.dispose();
    }
  }, 60_000);
});

// ---------------------------------------------------------------- full run

describe("the full run sees the front page", () => {
  test("fullRunProblem names a run whose site serves the placeholder", async () => {
    const { fullRun, fullRunProblem } = await import("../../scripts/local-full-run.ts");
    const result = await fullRun({
      command: [process.execPath, join(import.meta.dir, "placeholder-launcher.ts")],
      cwd: root,
      timeoutSeconds: 60,
    });
    // The run itself is whole: only the site is wrong.
    expect(result.status).toBe("done");
    const problem = fullRunProblem(result as Any);
    expect(problem).not.toBeNull();
    expect(String(problem)).toMatch(/placeholder/i);
  }, 120_000);
});
