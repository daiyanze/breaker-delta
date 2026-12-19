import { Database as SQLite } from "bun:sqlite";
import { afterAll, describe, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sqliteDatabase } from "@bd/db/bun";
import { handle } from "../select.ts";
import { startSite } from "./server.ts";

const placeholder = startSite({ port: 0, vars: {} });
const fixtures = startSite({ port: 0, vars: { READ_SOURCE: "fixtures" } });
afterAll(async () => {
  await placeholder.stop();
  await fixtures.stop();
});

describe("the local site server", () => {
  test("listens on localhost by default", () => {
    expect(placeholder.url).toStartWith("http://127.0.0.1:");
  });

  test("serves the same site core as Cloudflare", async () => {
    expect(await (await fetch(`${placeholder.url}/`)).text()).toContain("2.0 scaffold");
    expect(await (await fetch(`${fixtures.url}/`)).text()).toContain(
      "Tallest wave of the 14:00 edition",
    );
    expect((await fetch(`${fixtures.url}/health`)).status).toBe(200);
  });
});

describe("the local site's purge (#35)", () => {
  test("receives the call in process, logs ids and counts, and has no route", async () => {
    const lines: string[] = [];
    const site = startSite({ port: 0, vars: {}, log: (l) => lines.push(l) });
    try {
      const result = await site.purge({ slot: "20261119T0500", topicIds: ["t1", "t2"] });
      expect(result).toEqual({ purged: 0 });
      expect(lines).toEqual(["[site] purge 20261119T0500: 2 topics, 0 dropped"]);
      expect((await fetch(`${site.url}/__purge`, { method: "POST" })).status).toBe(404);
    } finally {
      await site.stop();
    }
  });
});

// The content database the pipeline leaves (ADR 0021, section 7). The
// migrations are read as files, not imported: the site never imports the
// pipeline (check-deps).
const MIGRATIONS = join(import.meta.dir, "..", "..", "..", "..", "packages", "db", "migrations");
const NOTES = ["Fixture data.", "示例数据。", "サンプルデータです。"];

function migrated(path: string): void {
  const sqlite = new SQLite(path, { create: true });
  for (const name of readdirSync(MIGRATIONS).sort()) {
    if (name.endsWith(".sql")) sqlite.exec(readFileSync(join(MIGRATIONS, name), "utf8"));
  }
  sqlite.close();
}

const dirs: string[] = [];
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});
function dataDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "bd-site-"));
  dirs.push(dir);
  return dir;
}

const page = async (url: string, path: string) => {
  const res = await fetch(`${url}${path}`, { redirect: "manual" });
  return { status: res.status, headers: res.headers, body: await res.text() };
};

describe("before the pipeline", () => {
  test("with no file: the placeholder, and the folder stays empty", async () => {
    const dir = dataDir();
    const site = startSite({ port: 0, vars: {}, dataDir: dir });
    try {
      for (const path of ["/", "/zh-hans/", "/topic/x"]) await page(site.url, path);
      expect((await page(site.url, "/")).body).toContain("2.0 scaffold");
      expect(readdirSync(dir)).toEqual([]);
    } finally {
      await site.stop();
    }
    expect(readdirSync(dir)).toEqual([]);
  });

  test("with an empty migrated file: the fresh page, with no fixture note in any language", async () => {
    const dir = dataDir();
    migrated(join(dir, "content.db"));
    const site = startSite({ port: 0, vars: {}, dataDir: dir });
    try {
      for (const path of ["/", "/zh-hans/", "/ja/"]) {
        const { status, body } = await page(site.url, path);
        expect(status).toBe(200);
        expect(body).not.toContain("2.0 scaffold");
        for (const note of NOTES) expect(body).not.toContain(note);
      }
      expect((await page(site.url, "/")).body).toContain("No waves yet.");
    } finally {
      await site.stop();
    }
  });

  test("stop() closes the file: it can be moved and removed", async () => {
    const dir = dataDir();
    migrated(join(dir, "content.db"));
    const site = startSite({ port: 0, vars: {}, dataDir: dir });
    expect((await page(site.url, "/")).status).toBe(200);
    await site.stop();
    // Windows refuses to move an open file; elsewhere `lsof` shows none (ADR 0021, P27).
    renameSync(dir, `${dir}-moved`);
    dirs.push(`${dir}-moved`);
    if (process.platform !== "win32") {
      const open = Bun.spawnSync([
        "lsof",
        "-n",
        "-p",
        String(process.pid),
        "-Fn",
      ]).stdout.toString();
      expect(open).not.toContain("content.db");
    }
  });

  test("READ_SOURCE=fixtures with a dataDir: the fixture set, with the note in each language", async () => {
    for (const withFile of [false, true]) {
      const dir = dataDir();
      if (withFile) migrated(join(dir, "content.db"));
      const site = startSite({ port: 0, vars: { READ_SOURCE: "fixtures" }, dataDir: dir });
      try {
        expect((await page(site.url, "/")).body).toContain("Tallest wave of the 14:00 edition");
        expect((await page(site.url, "/")).body).toContain(NOTES[0] as string);
        expect((await page(site.url, "/zh-hans/")).body).toContain(NOTES[1] as string);
        expect((await page(site.url, "/ja/")).body).toContain(NOTES[2] as string);
      } finally {
        await site.stop();
      }
    }
  });
});

interface Broken {
  name: string;
  make(path: string): void;
  logged: string;
  /** Replaced by a database while the site runs, it is read with no restart. */
  heals: boolean;
}

const BROKEN: Broken[] = [
  {
    name: "a file with no tables",
    make: (path) => new SQLite(path, { create: true }).exec("PRAGMA user_version = 1"),
    logged: "SQLiteError SQLITE_ERROR",
    heals: false,
  },
  {
    name: "stored settings the schema refuses",
    make(path) {
      migrated(path);
      const sqlite = new SQLite(path);
      sqlite.run("INSERT INTO settings (id, json, updated_at) VALUES (1, ?, 0)", [
        JSON.stringify({ recentScans: -1 }),
      ]);
      sqlite.close();
    },
    logged: "ZodError no code",
    heals: false,
  },
  {
    name: "a file that is not a database",
    make: (path) => writeFileSync(path, "not a database ".repeat(500)),
    logged: "SQLiteError SQLITE_NOTADB",
    heals: true,
  },
  {
    name: "a directory named content.db",
    make: (path) => mkdirSync(path),
    // macOS refuses to open a directory (ADR 0021, P28); Linux opens it and
    // the first read fails. The line names what SQLite said.
    logged:
      process.platform === "linux"
        ? "SQLiteError SQLITE_IOERR_READ"
        : "SQLiteError SQLITE_CANTOPEN",
    heals: true,
  },
];

describe("a database that cannot be read", () => {
  for (const broken of BROKEN) {
    test(`${broken.name}: pages are a plain 500 with one log line; the rest as usual`, async () => {
      const dir = dataDir();
      const file = join(dir, "content.db");
      broken.make(file);
      const lines: string[] = [];
      const site = startSite({ port: 0, vars: {}, dataDir: dir, log: (l) => lines.push(l) });
      try {
        expect((await page(site.url, "/health")).status).toBe(200);
        for (const path of ["/nope", "/favicon.ico"]) {
          expect((await page(site.url, path)).status).toBe(404);
        }
        expect(lines).toEqual([]);

        const front = await page(site.url, "/");
        expect(front.status).toBe(500);
        expect(front.headers.get("content-type")).toStartWith("text/plain");
        expect(front.headers.get("cache-control")).toBe("no-store");
        expect(front.body.toLowerCase()).not.toContain("select");
        expect(front.body).not.toContain(dir);
        expect(front.body).not.toContain("content.db");
        expect(front.body).not.toMatch(/\n\s+at |\.tsx?:\d/);
        expect(lines).toEqual([`[site] cannot read the database: ${broken.logged}`]);
        expect((await page(site.url, "/zh-hans/nope")).status).toBe(500);

        if (broken.heals) {
          rmSync(file, { recursive: true, force: true });
          migrated(file);
          expect((await page(site.url, "/")).status).toBe(200);
        }
      } finally {
        await site.stop();
      }

      const other = dataDir();
      broken.make(join(other, "content.db"));
      const fixtures = startSite({ port: 0, vars: { READ_SOURCE: "fixtures" }, dataDir: other });
      try {
        expect((await page(fixtures.url, "/")).status).toBe(200);
        expect((await page(fixtures.url, "/health")).status).toBe(200);
        expect((await page(fixtures.url, "/nope")).status).toBe(404);
      } finally {
        await fixtures.stop();
      }
    });
  }

  test("cannot be read: the opener is not called for /health or a path with no language and no route", async () => {
    let opened = 0;
    const data = {
      db: () => {
        opened++;
        throw new Error("not to be opened");
      },
      clock: { now: Date.now },
      log: () => {},
    };
    for (const path of ["/health", "/nope", "/favicon.ico", "/x/y"]) {
      await handle(new Request(`http://bd.test${path}`), {}, data);
    }
    expect(opened).toBe(0);
    // #67's files are pages of the site, so they read it (owner, 2026-12-05).
    expect((await handle(new Request("http://bd.test/robots.txt"), {}, data)).status).toBe(500);
    expect(opened).toBe(1);
  });

  test("cannot be read: a page's own read that fails is the plain 500 too, not the page that did not load (issue 138)", async () => {
    const dir = dataDir();
    migrated(join(dir, "content.db"));
    const sqlite = new SQLite(join(dir, "content.db"), { readonly: true });
    const real = sqliteDatabase(sqlite);
    // The settings read fine; only the topic page's own read of `topics` fails.
    const ioerr = (sql: string) => {
      if (!/from "topics"/i.test(sql)) return;
      throw Object.assign(new Error("disk I/O error"), {
        name: "SQLiteError",
        code: "SQLITE_IOERR",
      });
    };
    const db: typeof real = {
      all: (sql, ...p) => {
        ioerr(sql);
        return real.all(sql, ...p);
      },
      values: (sql, ...p) => {
        ioerr(sql);
        return real.values(sql, ...p);
      },
      first: (sql, ...p) => {
        ioerr(sql);
        return real.first(sql, ...p);
      },
      run: (sql, ...p) => real.run(sql, ...p),
      batch: (statements) => real.batch(statements),
    };
    const lines: string[] = [];
    const error = console.error;
    const logged: unknown[][] = [];
    console.error = (...args: unknown[]) => logged.push(args);
    try {
      const data = { db: () => db, clock: { now: Date.now }, log: (l: string) => lines.push(l) };
      expect((await handle(new Request("http://bd.test/"), {}, data)).status).toBe(200);
      const res = await handle(new Request("http://bd.test/topic/some-slug"), {}, data);
      expect(res.status).toBe(500);
      expect(res.headers.get("content-type")).toStartWith("text/plain");
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(lines).toEqual(["[site] cannot read the database: SQLiteError SQLITE_IOERR"]);
      expect(logged).toEqual([]);
    } finally {
      console.error = error;
      sqlite.close(true);
    }
  });

  // #138 (merged after this criterion was locked, owner's option 1 on #380):
  // a page's own error is the page that did not load, not a rejection.
  test("cannot be read is only what reading throws: a route's own TypeError is the page that did not load", async () => {
    const dir = dataDir();
    migrated(join(dir, "content.db"));
    const sqlite = new SQLite(join(dir, "content.db"), { readonly: true });
    // Loaded after select.ts, as the app loads it: routes.ts alone is an import cycle.
    const { ROUTES } = await import("../core/routes.ts");
    const route = ROUTES[0] as { handle: unknown };
    const original = route.handle;
    const bug = new TypeError("a page's bug");
    route.handle = () => Promise.reject(bug);
    const lines: string[] = [];
    const error = console.error;
    const logged: unknown[][] = [];
    console.error = (...args: unknown[]) => logged.push(args);
    try {
      const data = {
        db: () => sqliteDatabase(sqlite),
        clock: { now: Date.now },
        log: (l: string) => lines.push(l),
      };
      const res = await handle(new Request("http://bd.test/"), {}, data);
      expect(res.status).toBe(503);
      expect(res.headers.get("content-type")).toStartWith("text/html");
      expect(await res.text()).toContain("This page did not load.");
      expect(lines).toEqual([]);
      expect(logged.some((args) => args.includes(bug))).toBe(true);
    } finally {
      console.error = error;
      route.handle = original;
      sqlite.close(true);
    }
  });
});
