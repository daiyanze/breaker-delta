import { Database as SQLite } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { migrate } from "./migrate.ts";
import { MIGRATIONS } from "./migrations.ts";

const DIR = join(import.meta.dir, "../../../../packages/db/migrations");

describe("migrations", () => {
  // L36: a migration is never edited once it is on develop; a database that
  // applied it would never see the edit (wrangler and `migrate` skip it by
  // name). A new one goes in a new file and a new line of SHA256SUMS.
  test("each migration's text matches its line in SHA256SUMS, and every file has one", () => {
    const sums = readFileSync(join(DIR, "SHA256SUMS"), "utf8")
      .trim()
      .split("\n")
      .map((line) => line.split(/\s+/) as [string, string]);
    const files = readdirSync(DIR).filter((n) => n.endsWith(".sql"));
    expect(sums.map(([, name]) => name)).toEqual(files.sort());
    for (const [sum, name] of sums) {
      const actual = new Bun.CryptoHasher("sha256")
        .update(readFileSync(join(DIR, name)))
        .digest("hex");
      expect(`${actual}  ${name}`).toBe(`${sum}  ${name}`);
    }
  });

  test("every file in packages/db/migrations is embedded, with its exact text", () => {
    const files = readdirSync(DIR).filter((n) => n.endsWith(".sql"));
    expect(MIGRATIONS.map((m) => m.name)).toEqual(files.sort());
    for (const m of MIGRATIONS) expect(m.sql).toBe(readFileSync(join(DIR, m.name), "utf8"));
  });
});

describe("migrate", () => {
  test("applies the embedded migrations once, in order", () => {
    const sqlite = new SQLite(":memory:");
    expect(migrate(sqlite)).toEqual(MIGRATIONS.map((m) => m.name));
    expect(migrate(sqlite)).toEqual([]);
    const tables = sqlite.query("SELECT name FROM sqlite_master WHERE type = 'table'").all();
    expect(tables).toContainEqual({ name: "runs" });
    expect(tables).toContainEqual({ name: "run_steps" });
  });

  test("a database that applied 0006 before review_attempts was added to it gets the table (#248)", () => {
    const sqlite = new SQLite(":memory:");
    const before = MIGRATIONS.filter((m) => m.name < "0008").map((m) =>
      m.name === "0006_evidence.sql"
        ? { ...m, sql: m.sql.slice(0, m.sql.indexOf("-- A due prediction the review tried")) }
        : m,
    );
    migrate(sqlite, before);
    const has = () =>
      sqlite.query("SELECT name FROM sqlite_master WHERE name = 'review_attempts'").all().length;
    expect(has()).toBe(0);
    expect(migrate(sqlite)).toContain("0008_review_attempts.sql");
    expect(has()).toBe(1);
  });

  test("a failing migration leaves nothing behind and is not recorded", () => {
    const sqlite = new SQLite(":memory:");
    const bad = [
      { name: "0000_ok.sql", sql: "CREATE TABLE a (id INTEGER);" },
      { name: "0001_bad.sql", sql: "CREATE TABLE b (id INTEGER); NOT SQL;" },
    ];
    expect(() => migrate(sqlite, bad)).toThrow();
    const names = sqlite.query("SELECT name FROM _migrations").all();
    expect(names).toEqual([{ name: "0000_ok.sql" }]);
    const b = sqlite.query("SELECT name FROM sqlite_master WHERE name = 'b'").all();
    expect(b).toEqual([]);
  });
});
