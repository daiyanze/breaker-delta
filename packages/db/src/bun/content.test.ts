/** `readOnlyContent` on files in WAL mode, as the pipeline keeps its own (L23). */
import { Database as SQLite } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "@bd/ports";
import { CONTENT_FILE, type ReadOnlyContent, readOnlyContent } from "./index.ts";

let dir: string;
let path: string;
let content: ReadOnlyContent;
const writers: SQLite[] = [];

beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), "bd-content-")));
  path = join(dir, CONTENT_FILE);
  content = readOnlyContent(dir);
});
afterEach(() => {
  content.close();
  for (const w of writers.splice(0)) w.close(true);
  rmSync(dir, { recursive: true, force: true });
});

/** A connection with the pipeline's settings (`server.ts`), and a table of two rows. */
function writer(): SQLite {
  const sqlite = new SQLite(path, { create: true });
  writers.push(sqlite);
  sqlite.exec("PRAGMA journal_mode = WAL");
  sqlite.exec("PRAGMA busy_timeout = 5000");
  sqlite.exec("CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT NOT NULL)");
  sqlite.exec("INSERT INTO t VALUES (1, 'a'), (2, 'b')");
  return sqlite;
}

/** The content database; fails the test when there is none. */
function opened(): Database {
  const db = content.open();
  if (db === null) throw new Error("no database");
  return db;
}

const rejection = (p: Promise<unknown>) =>
  p.then(
    () => "not refused",
    (err: { code?: string }) => err.code,
  );

/** What `open()` throws, or null when it does not. */
function openError(): { name: string; code?: string } | null {
  try {
    content.open();
    return null;
  } catch (err) {
    return err as { name: string; code?: string };
  }
}

/** The files of the folder this process has open, counted without collecting garbage. */
function openFiles(): string[] {
  if (process.platform === "linux") {
    return readdirSync("/proc/self/fd").flatMap((fd) => {
      try {
        const target = readlinkSync(`/proc/self/fd/${fd}`);
        return target.startsWith(dir) ? [target] : [];
      } catch {
        return []; // the descriptor that read the list is closed by now
      }
    });
  }
  const { stdout } = Bun.spawnSync(["lsof", "-p", String(process.pid), "-Fn"]);
  const lines = stdout.toString().split("\n");
  if (lines.length < 10) throw new Error("lsof listed nothing");
  return lines.filter((line) => line.startsWith(`n${dir}`)).map((line) => line.slice(1));
}

/**
 * A WAL writer in another process, as beside the site's reader in this one:
 * its own files are not in this process's list.
 */
async function writerProcess(): Promise<{ stop(): Promise<void> }> {
  const code = `
    const { Database } = require("bun:sqlite");
    const db = new Database(process.argv[1], { create: true });
    db.exec("PRAGMA journal_mode = WAL");
    db.exec("CREATE TABLE t (id INTEGER PRIMARY KEY)");
    db.exec("INSERT INTO t VALUES (1)");
    console.log("ready");
    await new Response(Bun.stdin.stream()).text();
  `;
  const proc = Bun.spawn([process.execPath, "-e", code, path], { stdin: "pipe", stdout: "pipe" });
  const first = await proc.stdout.getReader().read();
  expect(new TextDecoder().decode(first.value).trim()).toBe("ready");
  return {
    async stop() {
      proc.stdin.end();
      await proc.exited;
    },
  };
}

describe("readOnlyContent", () => {
  test("no file: null, the folder stays empty; the database once the file exists", async () => {
    expect(content.open()).toBeNull();
    expect(content.open()).toBeNull();
    expect(readdirSync(dir)).toEqual([]);
    writer();
    expect(await opened().all("SELECT id, name FROM t ORDER BY id")).toEqual([
      { id: 1, name: "a" },
      { id: 2, name: "b" },
    ]);
  });

  test("no folder: null, and none is made", () => {
    rmSync(dir, { recursive: true });
    expect(content.open()).toBeNull();
    expect(() => readdirSync(dir)).toThrow("ENOENT");
  });

  test("the handle is kept: every call gives the same database", () => {
    writer();
    expect(opened()).toBe(opened());
  });

  test("beside a WAL writer it sees a later commit and a later column", async () => {
    const w = writer();
    const db = opened();
    expect(await db.first("SELECT COUNT(*) AS n FROM t")).toEqual({ n: 2 });
    w.exec("BEGIN IMMEDIATE");
    w.exec("INSERT INTO t VALUES (3, 'c')");
    expect(await db.first("SELECT COUNT(*) AS n FROM t")).toEqual({ n: 2 });
    w.exec("COMMIT");
    expect(await db.first("SELECT COUNT(*) AS n FROM t")).toEqual({ n: 3 });
    w.exec("ALTER TABLE t ADD COLUMN extra TEXT");
    w.exec("UPDATE t SET extra = 'x' WHERE id = 3");
    expect(await db.first("SELECT extra FROM t WHERE id = 3")).toEqual({ extra: "x" });
  });

  test("waits for a lock as long as the pipeline does", async () => {
    writer();
    expect(await opened().first("PRAGMA busy_timeout")).toEqual({ timeout: 5000 });
  });

  test("a write is refused with SQLITE_READONLY and changes no row", async () => {
    const w = writer();
    const db = opened();
    // A writable handle with `query_only` set would take writes after this.
    await db.run("PRAGMA query_only = 0");
    expect(await rejection(db.run("INSERT INTO t VALUES (9, 'z')"))).toBe("SQLITE_READONLY");
    const batch = [{ sql: "UPDATE t SET name = 'z'" }, { sql: "DELETE FROM t" }];
    expect(await rejection(db.batch(batch))).toBe("SQLITE_READONLY");
    expect(await rejection(db.all("DELETE FROM t RETURNING id"))).toBe("SQLITE_READONLY");
    expect(w.query("SELECT id, name FROM t ORDER BY id").all()).toEqual([
      { id: 1, name: "a" },
      { id: 2, name: "b" },
    ]);
    // A refused batch leaves no transaction open: reads go on.
    expect(await db.first("SELECT COUNT(*) AS n FROM t")).toEqual({ n: 2 });
  });

  test("after close() the next open() works, and close() twice is not an error", async () => {
    writer();
    const before = opened();
    content.close();
    content.close();
    expect(opened()).not.toBe(before);
    expect(await opened().first("SELECT COUNT(*) AS n FROM t")).toEqual({ n: 2 });
  });

  test.skipIf(process.platform === "win32")(
    "after one read, close() leaves no file of the folder open",
    async () => {
      const other = await writerProcess();
      try {
        expect(await opened().all("SELECT id FROM t")).toEqual([{ id: 1 }]);
        expect(openFiles()).toContain(path); // the count sees an open file
        content.close();
        expect(openFiles()).toEqual([]);
      } finally {
        await other.stop();
      }
    },
  );

  // Apple's SQLite throws here (probe P3). SQLite 3.53 makes the two files and
  // reads; which of the two a system does is not asserted.
  test("a WAL file with no -wal and -shm: read, or a throw that leaves no file open", async () => {
    const other = await writerProcess();
    copyFileSync(path, join(dir, "copy"));
    await other.stop();
    for (const name of readdirSync(dir)) if (name.startsWith(CONTENT_FILE)) rmSync(join(dir, name));
    copyFileSync(join(dir, "copy"), path);
    const error = openError();
    if (error) expect(error.code).toBe("SQLITE_CANTOPEN");
    if (error && process.platform !== "win32") expect(openFiles()).toEqual([]);
    const w = new SQLite(path);
    writers.push(w);
    w.query("SELECT COUNT(*) FROM sqlite_schema").get();
    expect(await opened().first("SELECT 1 AS one")).toEqual({ one: 1 });
  });

  /** A file that is a database, made elsewhere and put in `content.db`'s place. */
  function replaceWithDatabase() {
    const elsewhere = mkdtempSync(join(tmpdir(), "bd-content-new-"));
    const made = new SQLite(join(elsewhere, "new.db"), { create: true });
    made.exec("CREATE TABLE t (id INTEGER PRIMARY KEY)");
    made.exec("INSERT INTO t VALUES (7)");
    made.close(true);
    rmSync(path, { recursive: true });
    copyFileSync(join(elsewhere, "new.db"), path);
    rmSync(elsewhere, { recursive: true });
  }

  for (const [what, codes, plant] of [
    // Apple's SQLite refuses to open a directory; the one Bun ships elsewhere fails to read it.
    ["a directory", /^SQLITE_(CANTOPEN|IOERR_READ)$/, () => mkdirSync(path)],
    [
      "a file that is not a database",
      /^SQLITE_NOTADB$/,
      () => writeFileSync(path, "not a database, and longer than one header. ".repeat(40)),
    ],
  ] as const) {
    test(`${what} named content.db: throws, leaves no file open, and works once replaced`, async () => {
      plant();
      for (let i = 0; i < 2; i++) {
        const error = openError();
        expect(error?.name).toBe("SQLiteError");
        expect(error?.code).toMatch(codes);
        if (process.platform !== "win32") expect(openFiles()).toEqual([]);
      }
      replaceWithDatabase();
      expect(await opened().all("SELECT id FROM t")).toEqual([{ id: 7 }]);
    });
  }
});

test("@bd/db/bun loads by path with no package installed (ADR 0021, probe P26)", () => {
  const files = readdirSync(import.meta.dir).filter((f) => !f.endsWith(".test.ts"));
  for (const f of files) copyFileSync(join(import.meta.dir, f), join(dir, f));
  const load = `console.log(Object.keys(await import(${JSON.stringify(join(dir, "index.ts"))})).join())`;
  const run = Bun.spawnSync([process.execPath, "--no-install", "-e", load], { cwd: dir });
  expect(run.stderr.toString()).toBe("");
  expect(run.stdout.toString().trim()).toBe("CONTENT_FILE,readOnlyContent,sqliteDatabase");
});
