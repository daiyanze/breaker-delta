/**
 * The drizzle schema in `@bd/db` and the SQL migrations describe the same
 * database. Queries are typed from the schema and run against tables the
 * migrations made, so a column, a NOT NULL, a default, an index or a CHECK
 * that is in one and not the other is a bug in waiting.
 */
import { Database as SQLite } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SourceCategorySchema } from "@bd/contracts";
import * as schema from "@bd/db";
import * as privateSchema from "@bd/private-db";
import type { SQL } from "drizzle-orm";
import { getTableConfig, SQLiteSyncDialect, SQLiteTable } from "drizzle-orm/sqlite-core";
import { migrate } from "../src/local/migrate.ts";
import { MIGRATIONS, type Migration } from "../src/local/migrations.ts";

const tablesOf = (module: Record<string, unknown>) =>
  Object.values(module).filter((v): v is SQLiteTable => v instanceof SQLiteTable);
const tables = tablesOf(schema);

/** The private database's migrations, read from its own directory (#18). */
const PRIVATE_DIR = join(import.meta.dir, "../../../packages/private-db/migrations");
const PRIVATE_MIGRATIONS: Migration[] = readdirSync(PRIVATE_DIR)
  .filter((n) => n.endsWith(".sql"))
  .map((name) => ({ name, sql: readFileSync(join(PRIVATE_DIR, name), "utf8") }));

function migrated(): SQLite {
  const sqlite = new SQLite(":memory:");
  migrate(sqlite);
  return sqlite;
}

function migratedPrivate(): SQLite {
  const sqlite = new SQLite(":memory:");
  migrate(sqlite, PRIVATE_MIGRATIONS);
  return sqlite;
}

/** Each database: its drizzle tables and a fresh copy with its migrations applied. */
const DATABASES = [
  { name: "content", tables, migrated },
  { name: "private", tables: tablesOf(privateSchema), migrated: migratedPrivate },
];

interface Column {
  name: string;
  notnull: number;
  pk: number;
  dflt_value: string | null;
}

interface IndexRow {
  name: string;
  unique: number;
  origin: string;
  partial: number;
}

/** A drizzle default as SQLite prints it in `table_info`. */
function sqlDefault(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value ? "1" : "0";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return `'${value}'`;
  throw new Error(`unexpected default ${String(value)}`);
}

function indexColumns(sqlite: SQLite, index: string): string[] {
  const rows = sqlite.query(`PRAGMA index_info("${index}")`).all() as { name: string }[];
  return rows.map((r) => r.name);
}

/** The SQL text of a partial index's WHERE, as SQLite stored it; null when not partial. */
function indexWhere(sqlite: SQLite, index: string): string | null {
  const row = sqlite.query("SELECT sql FROM sqlite_master WHERE name = ?1").get(index) as {
    sql: string;
  };
  return / WHERE (.*)$/s.exec(row.sql)?.[1] ?? null;
}

/** Named CHECKs in a table's CREATE statement, one per line as the migrations write them. */
function tableChecks(sqlite: SQLite, table: string) {
  const row = sqlite.query("SELECT sql FROM sqlite_master WHERE name = ?1").get(table) as {
    sql: string;
  };
  const named = [...row.sql.matchAll(/CONSTRAINT (\w+) CHECK \((.*)\),?$/gm)].map((m) => ({
    name: m[1] as string,
    value: m[2] as string,
  }));
  // An unnamed or column-level CHECK would escape the comparison: refuse it.
  const all = row.sql.match(/\bCHECK\b/gi)?.length ?? 0;
  if (all !== named.length) {
    throw new Error(`${table}: write each CHECK as its own line, CONSTRAINT <name> CHECK (...)`);
  }
  return named;
}

const dialect = new SQLiteSyncDialect();
const render = (value: SQL) => dialect.sqlToQuery(value).sql;

type TableConfig = ReturnType<typeof getTableConfig>;
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

/** One table as the database has it and as the schema declares it, in the same shape. */
function sides(sqlite: SQLite, config: TableConfig) {
  const cols = sqlite.query(`PRAGMA table_info("${config.name}")`).all() as Column[];
  const list = sqlite.query(`PRAGMA index_list("${config.name}")`).all() as IndexRow[];
  const db = {
    columns: cols
      .map((c) => ({ name: c.name, notNull: c.notnull === 1 || c.pk > 0, default: c.dflt_value }))
      .sort(byName),
    primaryKey: cols
      .filter((c) => c.pk > 0)
      .sort((a, b) => a.pk - b.pk)
      .map((c) => c.name),
    indexes: list
      .filter((i) => i.origin === "c")
      .map((i) => ({
        name: i.name,
        unique: i.unique === 1,
        where: i.partial === 1 ? indexWhere(sqlite, i.name) : null,
        columns: indexColumns(sqlite, i.name),
      }))
      .sort(byName),
    // UNIQUE written on a column: SQLite names the index itself.
    uniqueColumns: list
      .filter((i) => i.origin === "u")
      .map((i) => indexColumns(sqlite, i.name).join(","))
      .sort(),
    checks: tableChecks(sqlite, config.name).sort(byName),
  };
  const declared = {
    columns: config.columns
      .map((c) => ({
        name: c.name,
        notNull: c.notNull || c.primary,
        default: sqlDefault(c.default),
      }))
      .sort(byName),
    primaryKey: [
      ...config.columns.filter((c) => c.primary).map((c) => c.name),
      ...config.primaryKeys.flatMap((pk) => pk.columns.map((c) => c.name)),
    ],
    indexes: config.indexes
      .map((i) => ({
        name: i.config.name,
        unique: i.config.unique,
        where: i.config.where ? render(i.config.where) : null,
        columns: i.config.columns.map((c) => (c as { name: string }).name),
      }))
      .sort(byName),
    uniqueColumns: config.columns
      .filter((c) => c.isUnique)
      .map((c) => c.name)
      .sort(),
    checks: config.checks.map((c) => ({ name: c.name, value: render(c.value) })).sort(byName),
  };
  return { db, declared };
}

for (const database of DATABASES) {
  describe(`${database.name} schema and migrations`, () => {
    test("every migrated table is in the schema, and the other way round", () => {
      const sqlite = database.migrated();
      const inDb = sqlite
        .query(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('_migrations', 'sqlite_sequence')",
        )
        .all() as { name: string }[];
      const inSchema = database.tables.map((t) => getTableConfig(t).name);
      expect(inDb.map((r) => r.name).sort()).toEqual(inSchema.sort());
    });

    for (const table of database.tables) {
      const config = getTableConfig(table);
      test(`${config.name}: same columns, NOT NULLs, defaults, keys and indexes`, () => {
        const { db, declared } = sides(database.migrated(), config);
        expect(db).toEqual(declared);
      });
    }
  });
}

describe("the two databases (#18)", () => {
  test("share no table: subscriber data never lands in the content database", () => {
    const names = (sqlite: SQLite) =>
      (
        sqlite.query("SELECT name FROM sqlite_master WHERE type = 'table'").all() as {
          name: string;
        }[]
      ).map((r) => r.name);
    const content = names(migrated());
    for (const name of names(migratedPrivate())) {
      if (name === "_migrations" || name === "sqlite_sequence") continue;
      expect(content).not.toContain(name);
    }
  });
});

describe("schema and migrations", () => {
  test("the comparison sees each kind of drift", () => {
    const config = getTableConfig(schema.echoes);
    const good = sides(migrated(), config).declared;
    const drifted = (sql: string) => {
      const sqlite = new SQLite(":memory:");
      sqlite.exec(sql);
      return sides(sqlite, config).db;
    };
    const columns = `id TEXT PRIMARY KEY, url TEXT NOT NULL UNIQUE, group_id TEXT NOT NULL,
      title TEXT NOT NULL, lang TEXT NOT NULL DEFAULT 'und', excerpt TEXT, published_at INTEGER,
      first_seen_at INTEGER NOT NULL, first_slot TEXT NOT NULL, topic_id TEXT,
      image_url TEXT, image_width INTEGER, image_height INTEGER, scope TEXT`;
    const indexes = `CREATE INDEX echoes_topic ON echoes (topic_id);
      CREATE INDEX echoes_group ON echoes (group_id, first_seen_at);
      CREATE INDEX echoes_seen ON echoes (first_seen_at);`;
    // The planted copy matches, so each change below is what makes it differ.
    expect(drifted(`CREATE TABLE echoes (${columns}); ${indexes}`)).toEqual(good);
    const cases = [
      columns.replace("lang TEXT NOT NULL DEFAULT 'und'", "lang TEXT NOT NULL"),
      columns.replace("first_slot TEXT NOT NULL", "first_slot TEXT"),
      columns.replace(" excerpt TEXT,", ""),
      columns.replace("url TEXT NOT NULL UNIQUE", "url TEXT NOT NULL"),
    ];
    for (const c of cases)
      expect(drifted(`CREATE TABLE echoes (${c}); ${indexes}`)).not.toEqual(good);
    const noIndex = indexes.replace("CREATE INDEX echoes_seen ON echoes (first_seen_at);", "");
    expect(drifted(`CREATE TABLE echoes (${columns}); ${noIndex}`)).not.toEqual(good);
    const partial = indexes.replace("(first_seen_at);", "(first_seen_at) WHERE topic_id IS NULL;");
    expect(drifted(`CREATE TABLE echoes (${columns}); ${partial}`)).not.toEqual(good);
    const checked = `${columns},\n  CONSTRAINT echoes_lang CHECK (lang <> '')`;
    expect(drifted(`CREATE TABLE echoes (${checked}); ${indexes}`)).not.toEqual(good);
    const unnamed = columns.replace(
      "title TEXT NOT NULL",
      "title TEXT NOT NULL CHECK (title <> '')",
    );
    expect(() => drifted(`CREATE TABLE echoes (${unnamed}); ${indexes}`)).toThrow(/CONSTRAINT/);
  });

  test("the comparison sees a changed WHERE and a changed CHECK", () => {
    const config = getTableConfig(schema.events);
    const good = sides(migrated(), config).declared;
    const sqlite = new SQLite(":memory:");
    // The real table, but one partial index and the type CHECK changed.
    const real = migrated()
      .query("SELECT sql FROM sqlite_master WHERE tbl_name = 'events' AND sql IS NOT NULL")
      .all() as { sql: string }[];
    for (const { sql } of real) {
      sqlite.exec(
        sql
          .replace("WHERE type = 'summary_updated'", "WHERE type = 'corrected'")
          .replace("'went_flat'))", "'gone'))"),
      );
    }
    const db = sides(sqlite, config).db;
    expect(db.indexes).not.toEqual(good.indexes);
    expect(db.checks).not.toEqual(good.checks);
  });
});

describe("content tables", () => {
  test("a topic forms once", () => {
    const sqlite = migrated();
    const add = sqlite.query(
      "INSERT INTO events (type, topic_id, slot, at) VALUES (?1, 't1', ?2, 0)",
    );
    add.run("wave_formed", "20261119T0500");
    expect(() => add.run("wave_formed", "20261119T0600")).toThrow(/UNIQUE/);
  });

  test("a resumed run cannot write a detected event twice, but desk events may repeat", () => {
    const sqlite = migrated();
    const add = sqlite.query(
      "INSERT INTO events (type, topic_id, slot, at) VALUES (?1, 't1', '20261119T0500', 0)",
    );
    add.run("wave_rising");
    expect(() => add.run("wave_rising")).toThrow(/UNIQUE/);
    add.run("went_flat");
    expect(() => add.run("went_flat")).toThrow(/UNIQUE/);
    add.run("corrected");
    add.run("corrected");
    add.run("verdict");
    add.run("verdict");
  });

  test("a summary version is published once per topic; discarded attempts have none", () => {
    const sqlite = migrated();
    const add = sqlite.query(
      `INSERT INTO summaries (id, topic_id, version, status, reason, writer, slot, created_at)
       VALUES (?1, 't1', ?2, ?3, 'formed', 'p', '20261119T0500', 0)`,
    );
    add.run("s1", 1, "published");
    expect(() => add.run("s2", 1, "published")).toThrow(/UNIQUE/);
    add.run("s3", null, "discarded");
    add.run("s4", null, "discarded");
    add.run("s5", 2, "published");
  });

  test("a summary gets one summary_updated event", () => {
    const sqlite = migrated();
    const add = sqlite.query(
      "INSERT INTO events (type, topic_id, slot, at, summary_id) VALUES ('summary_updated', 't1', ?1, 0, ?2)",
    );
    add.run("20261119T0500", "s1");
    expect(() => add.run("20261119T0600", "s1")).toThrow(/UNIQUE/);
    add.run("20261119T0600", "s2");
  });

  test("a published summary has a version and a discarded one has none", () => {
    const sqlite = migrated();
    const add = sqlite.query(
      `INSERT INTO summaries (id, topic_id, version, status, reason, writer, slot, created_at)
       VALUES (?1, 't1', ?2, ?3, 'formed', 'p', '20261119T0500', 0)`,
    );
    expect(() => add.run("s1", null, "published")).toThrow(/CHECK/);
    expect(() => add.run("s2", 1, "discarded")).toThrow(/CHECK/);
    expect(() => add.run("s3", 1, "draft")).toThrow(/CHECK/);
  });

  test("enum columns refuse values no reader expects", () => {
    const sqlite = migrated();
    const bad = [
      "INSERT INTO topics (id, slug, name, state, created_at) VALUES ('t', 's', 'n', 'wave', 0)",
      "INSERT INTO events (type, topic_id, slot, at) VALUES ('wave_fell', 't', 's', 0)",
      `INSERT INTO verdicts (id, prediction_id, outcome, status, lang, reason, decided_at)
       VALUES ('v', 'p', 'win', 'proposed', 'en', 'r', 0)`,
      "INSERT INTO corrections (id, summary_id, kind, editor, at) VALUES ('c', 's', 'edit', 'e', 0)",
    ];
    for (const q of bad) expect(() => sqlite.run(q)).toThrow(/CHECK/);
  });

  test("one prediction per topic", () => {
    const sqlite = migrated();
    const add = sqlite.query(
      `INSERT INTO predictions (id, topic_id, summary_id, lang, criterion, hash, registered_at, due_at)
       VALUES (?1, 't1', 's1', 'en', 'c', 'h', 0, 1)`,
    );
    add.run("p1");
    expect(() => add.run("p2")).toThrow(/UNIQUE/);
  });

  test("an echo URL is stored once", () => {
    const sqlite = migrated();
    const add = sqlite.query(
      `INSERT INTO echoes (id, url, group_id, title, first_seen_at, first_slot)
       VALUES (?1, 'https://example.com/a', 'hn', 'A', 0, '20261119T0500')`,
    );
    add.run("e1");
    expect(() => add.run("e2")).toThrow(/UNIQUE/);
    const row = sqlite.query("SELECT lang, topic_id FROM echoes").get();
    expect(row).toEqual({ lang: "und", topic_id: null });
  });
});

describe("source tables (ADR 0021)", () => {
  const NAMES = ["source_facts", "source_texts", "source_members"];

  test("source_facts: a category outside SourceCategorySchema is refused, and each one in it is not", () => {
    const add = migrated().query("INSERT INTO source_facts (group_id, category) VALUES (?1, ?2)");
    for (const category of SourceCategorySchema.options) add.run(category, category);
    for (const category of ["blog", "", "Forum", "first_hand"]) {
      expect(() => add.run("g", category)).toThrow(
        /CHECK constraint failed: source_facts_category/,
      );
    }
  });

  test("source_facts: a row with no category is refused", () => {
    const sqlite = migrated();
    const refused = /NOT NULL constraint failed: source_facts\.category/;
    expect(() => sqlite.run("INSERT INTO source_facts (group_id) VALUES ('g')")).toThrow(refused);
    expect(() =>
      sqlite.run("INSERT INTO source_facts (group_id, category) VALUES ('g', NULL)"),
    ).toThrow(refused);
  });

  test("source_facts is one row per group, source_texts per language, source_members per position", () => {
    const sqlite = migrated();
    const twice = (sql: string) => {
      sqlite.run(sql);
      expect(() => sqlite.run(sql)).toThrow(/UNIQUE/);
    };
    // Two groups, so that a key without `group_id` refuses the second.
    for (const g of ["g", "h"]) {
      twice(`INSERT INTO source_facts (group_id, category) VALUES ('${g}', 'forum')`);
      twice(`INSERT INTO source_texts (group_id, lang, description) VALUES ('${g}', 'en', 'd')`);
      twice(`INSERT INTO source_texts (group_id, lang, description) VALUES ('${g}', 'ja', 'd')`);
      twice(`INSERT INTO source_members (group_id, position, name) VALUES ('${g}', 0, 'n')`);
      twice(`INSERT INTO source_members (group_id, position, name) VALUES ('${g}', 1, 'n')`);
    }
    const facts = sqlite.query("SELECT * FROM source_facts ORDER BY group_id").all();
    expect(facts).toEqual([
      { group_id: "g", category: "forum", delisted_at: null },
      { group_id: "h", category: "forum", delisted_at: null },
    ]);
  });

  // The generated comparison reads no column's type, and takes a key column of
  // the migration as NOT NULL whether or not the migration says so.
  test("source_facts, source_texts and source_members: every column's type and NOT NULL, both sides", () => {
    const want: Record<string, unknown[]> = {
      source_facts: [
        ["group_id", "text", true],
        ["category", "text", true],
        ["delisted_at", "integer", false],
      ],
      source_texts: [
        ["group_id", "text", true],
        ["lang", "text", true],
        ["description", "text", true],
      ],
      source_members: [
        ["group_id", "text", true],
        ["position", "integer", true],
        ["name", "text", true],
      ],
    };
    const sqlite = migrated();
    for (const table of [schema.sourceFacts, schema.sourceTexts, schema.sourceMembers]) {
      const { name, columns } = getTableConfig(table);
      const inDb = sqlite
        .query(`PRAGMA table_info("${name}")`)
        .all()
        .map((c) => c as Column & { type: string })
        .map((c) => [c.name, c.type.toLowerCase(), c.notnull === 1]);
      const declared = columns.map((c) => [c.name, c.getSQLType(), c.notNull]);
      expect({ name, inDb, declared }).toEqual({
        name,
        inDb: want[name] as (typeof inDb)[number][],
        declared: want[name] as (typeof declared)[number][],
      });
    }
  });

  test("the generated comparison of source_facts, source_texts and source_members sees drift", () => {
    const original = migrated();
    const sqlOf = (name: string) =>
      (original.query("SELECT sql FROM sqlite_master WHERE name = ?1").get(name) as { sql: string })
        .sql;
    const planted: [SQLiteTable, [from: string | RegExp, to: string][]][] = [
      [
        schema.sourceFacts,
        [
          ["'forum', ", ""],
          ["'charts')", "'charts', 'other')"],
          ["'forum', 'model_hub'", "'model_hub', 'forum'"],
          ["CONSTRAINT source_facts_category", "CONSTRAINT source_facts_kind"],
          [/,\s*CONSTRAINT .*/, ""],
          ["category TEXT NOT NULL", "category TEXT"],
          ["category TEXT NOT NULL", "category TEXT NOT NULL DEFAULT 'forum'"],
          ["category TEXT NOT NULL", "category TEXT NOT NULL UNIQUE"],
          ["delisted_at INTEGER", "delisted_at INTEGER NOT NULL"],
          ["  delisted_at INTEGER,\n", ""],
          ["  delisted_at INTEGER,\n", "  delisted_at INTEGER,\n  listed INTEGER,\n"],
          [" PRIMARY KEY", ""],
        ],
      ],
      [
        schema.sourceTexts,
        [
          ["description TEXT NOT NULL", "description TEXT"],
          ["PRIMARY KEY (group_id, lang)", "PRIMARY KEY (lang, group_id)"],
          ["PRIMARY KEY (group_id, lang)", "PRIMARY KEY (group_id)"],
          [",\n  PRIMARY KEY (group_id, lang)", ""],
        ],
      ],
      [
        schema.sourceMembers,
        [
          ["name TEXT NOT NULL", "name TEXT"],
          ["PRIMARY KEY (group_id, position)", "PRIMARY KEY (position, group_id)"],
          ["PRIMARY KEY (group_id, position)", "PRIMARY KEY (group_id)"],
          [",\n  PRIMARY KEY (group_id, position)", ""],
        ],
      ],
    ];
    for (const [table, changes] of planted) {
      const config = getTableConfig(table);
      const compare = (sql: string) => {
        const sqlite = new SQLite(":memory:");
        sqlite.exec(sql);
        return sides(sqlite, config);
      };
      const sql = sqlOf(config.name);
      const same = compare(sql);
      expect(same.db).toEqual(same.declared);
      for (const [from, to] of changes) {
        const changed = sql.replace(from, to);
        // A change that did not apply would prove nothing.
        expect({ from, applied: changed !== sql }).toEqual({ from, applied: true });
        const drifted = compare(changed);
        expect(drifted.db).not.toEqual(drifted.declared);
      }
    }
  });

  test("0005_source_facts leaves every row stored before it as it was, and its own tables empty", () => {
    const at = MIGRATIONS.findIndex((m) => m.name === "0005_source_facts.sql");
    expect(at).toBe(5);
    const dir = mkdtempSync(join(tmpdir(), "bd-source-facts-"));
    // The file in the journal mode `startPipeline` gives it (L23).
    const sqlite = new SQLite(join(dir, "content.db"), { create: true });
    try {
      sqlite.exec("PRAGMA journal_mode = WAL");
      migrate(sqlite, MIGRATIONS.slice(0, at));
      sqlite.exec(`
        INSERT INTO source_groups (id, name, layer, enabled, min_interval_minutes)
          VALUES ('devto', 'DEV Community', 2, 0, 1440);
        INSERT INTO settings (id, json, updated_at) VALUES (1, '{}', 1);
        INSERT INTO settings_history (json, changed_at) VALUES ('{}', 1);
        INSERT INTO runs (slot, status, started_at) VALUES ('20261119T0500', 'done', 1);
        INSERT INTO run_steps (slot, step, status, attempts, finished_at)
          VALUES ('20261119T0500', 'scan', 'done', 1, 2);
        INSERT INTO scan_results (slot, group_id, ok) VALUES ('20261119T0500', 'devto', 1);
        INSERT INTO echoes (id, url, group_id, title, first_seen_at, first_slot)
          VALUES ('e1', 'https://example.com/a', 'devto', 'A', 1, '20261119T0500');
        INSERT INTO echo_metrics (echo_id, slot, seen_at) VALUES ('e1', '20261119T0500', 1);
        INSERT INTO topics (id, slug, name, created_at) VALUES ('t1', 's1', 'N', 1);
        INSERT INTO topic_aliases (topic_id, alias, created_at) VALUES ('t1', 'n', 1);
        INSERT INTO topic_edits (kind, topic_id, editor, at) VALUES ('rename', 't1', 'ed', 1);
        INSERT INTO wave_points (slot, topic_id, state, height, source_count, echo_count)
          VALUES ('20261119T0500', 't1', 'up', 1, 1, 1);
        INSERT INTO summaries (id, topic_id, version, status, reason, writer, slot, created_at)
          VALUES ('s1', 't1', 1, 'published', 'formed', 'p', '20261119T0500', 1);
        INSERT INTO summary_texts (summary_id, lang, title, body) VALUES ('s1', 'en', 'T', 'B');
        INSERT INTO summary_evidence (summary_id, echo_id) VALUES ('s1', 'e1');
        INSERT INTO events (type, topic_id, slot, at) VALUES ('wave_formed', 't1', '20261119T0500', 1);
        INSERT INTO predictions (id, topic_id, summary_id, lang, criterion, hash, registered_at, due_at)
          VALUES ('p1', 't1', 's1', 'en', 'c', 'h', 1, 2);
        INSERT INTO verdicts (id, prediction_id, outcome, status, lang, reason, decided_at)
          VALUES ('v1', 'p1', 'hit', 'proposed', 'en', 'r', 1);
        INSERT INTO corrections (id, summary_id, kind, editor, at)
          VALUES ('c1', 's1', 'correction', 'ed', 1);
        INSERT INTO correction_texts (correction_id, lang, text) VALUES ('c1', 'en', 'T');
        INSERT INTO model_calls (slot, task, provider, model, outcome, at)
          VALUES ('20261119T0500', 'assign', 'p', 'm', 'ok', 1);
      `);
      const tables = (
        sqlite
          .query(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name <> '_migrations' ORDER BY name",
          )
          .all() as { name: string }[]
      ).map((t) => t.name);
      const contents = () =>
        tables.map((name) => ({
          name,
          sql: sqlite
            .query("SELECT name, sql FROM sqlite_master WHERE tbl_name = ?1 ORDER BY name")
            .all(name),
          rows: sqlite.query(`SELECT * FROM "${name}" ORDER BY rowid`).all(),
        }));
      const before = contents();
      // A table with no row would prove nothing about its rows.
      expect(before.filter((t) => t.rows.length === 0).map((t) => t.name)).toEqual([]);
      for (const name of NAMES) expect(tables).not.toContain(name);

      expect(migrate(sqlite, MIGRATIONS.slice(0, at + 1))).toEqual(["0005_source_facts.sql"]);

      expect(sqlite.query("SELECT * FROM source_groups").all()).toEqual([
        { id: "devto", name: "DEV Community", layer: 2, enabled: 0, min_interval_minutes: 1440 },
      ]);
      expect(contents()).toEqual(before);
      for (const name of NAMES) {
        const rows = sqlite.query(`SELECT * FROM ${name}`).all();
        expect({ name, rows }).toEqual({ name, rows: [] });
      }
    } finally {
      sqlite.close(true);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("WITHOUT ROWID tables (#449)", () => {
  /** The tables whose key is the table: D1 bills no autoindex row for them. */
  const WITHOUT_ROWID = ["echo_metrics", "wave_points"];

  test("echo_metrics, wave_points, event_points and event_deliveries are WITHOUT ROWID, and no other content table is", () => {
    const sqlite = migrated();
    // ADR 0038 (migration 0024): radar's points and delivery record too.
    const expected = [...WITHOUT_ROWID, "event_deliveries", "event_points"].sort();
    const wr = (
      sqlite
        .query("SELECT name FROM pragma_table_list WHERE schema = 'main' AND wr = 1 ORDER BY name")
        .all() as { name: string }[]
    ).map((t) => t.name);
    expect(wr).toEqual(expected);
    // No autoindex left to write: the key is the table.
    const auto = (
      sqlite
        .query(
          "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name IN ('echo_metrics', 'wave_points')",
        )
        .all() as { name: string }[]
    ).map((i) => i.name);
    expect(auto).toEqual(["wave_points_topic"]);
    sqlite.close();
  });

  test("0014_without_rowid keeps every row, the CHECK and the index", () => {
    const at = MIGRATIONS.findIndex((m) => m.name === "0014_without_rowid.sql");
    expect(at).toBeGreaterThan(0);
    const dir = mkdtempSync(join(tmpdir(), "bd-without-rowid-"));
    // The file in the journal mode `startPipeline` gives it (L23).
    const sqlite = new SQLite(join(dir, "content.db"), { create: true });
    try {
      sqlite.exec("PRAGMA journal_mode = WAL");
      migrate(sqlite, MIGRATIONS.slice(0, at));
      sqlite.exec(`
        INSERT INTO echo_metrics (echo_id, slot, heat, seen_at) VALUES
          ('e1', '20261207T0900', 12.5, 1), ('e1', '20261207T1000', 13, 2), ('e2', '20261207T0900', 0, 3);
        INSERT INTO wave_points (slot, topic_id, state, height, rank, source_count, echo_count) VALUES
          ('20261207T0900', 't1', 'up', 4.25, 1, 3, 5), ('20261207T0900', 't2', 'echo', 0.5, NULL, 1, 1),
          ('20261207T1000', 't1', 'flat', 2, NULL, 3, 5);
      `);
      const rows = () =>
        WITHOUT_ROWID.map((name) => ({
          name,
          rows: sqlite.query(`SELECT * FROM ${name} ORDER BY 1, 2`).all(),
        }));
      const before = rows();
      expect(migrate(sqlite, MIGRATIONS.slice(0, at + 1))).toEqual(["0014_without_rowid.sql"]);
      expect(rows()).toEqual(before);
      // The copy is gone and the index is back on the renamed table.
      const objects = sqlite
        .query(
          "SELECT type, name, tbl_name FROM sqlite_master WHERE name LIKE '%_wr' OR name = 'wave_points_topic'",
        )
        .all();
      expect(objects).toEqual([
        { type: "index", name: "wave_points_topic", tbl_name: "wave_points" },
      ]);
      expect(() =>
        sqlite.exec(
          "INSERT INTO wave_points (slot, topic_id, state, height, source_count, echo_count) VALUES ('s', 't', 'gone', 0, 0, 0)",
        ),
      ).toThrow(/CHECK constraint failed/);
      expect(() =>
        sqlite.exec(
          "INSERT INTO echo_metrics (echo_id, slot, seen_at) VALUES ('e1', '20261207T0900', 9)",
        ),
      ).toThrow(/UNIQUE constraint failed/);
    } finally {
      sqlite.close(true);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("private tables (#18)", () => {
  const ADD = `INSERT INTO subscribers (id, email, lang, edition, added_via, added_by, added_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0)`;

  test("an address is on the list once, and starts pending with no bounces", () => {
    const sqlite = migratedPrivate();
    const add = sqlite.query(ADD);
    add.run("s1", "a@example.com", "en", "morning", "form", null);
    expect(() => add.run("s2", "a@example.com", "ja", "weekly", "form", null)).toThrow(/UNIQUE/);
    const row = sqlite.query("SELECT status, bounces_in_a_row, stopped_at FROM subscribers").get();
    expect(row).toEqual({ status: "pending", bounces_in_a_row: 0, stopped_at: null });
  });

  test("an address added at the desk names its editor; one from the form does not", () => {
    const add = migratedPrivate().query(ADD);
    expect(() => add.run("s1", "a@example.com", "en", "morning", "desk", null)).toThrow(/CHECK/);
    expect(() => add.run("s2", "b@example.com", "en", "morning", "form", "ed")).toThrow(/CHECK/);
    add.run("s3", "c@example.com", "en", "morning", "desk", "ed");
    add.run("s4", "d@example.com", "en", "morning", "form", null);
  });

  test("enum columns refuse values no reader expects", () => {
    const sqlite = migratedPrivate();
    const add = sqlite.query(ADD);
    expect(() => add.run("s1", "a@example.com", "fr", "morning", "form", null)).toThrow(/CHECK/);
    expect(() => add.run("s2", "b@example.com", "en", "daily", "form", null)).toThrow(/CHECK/);
    expect(() => add.run("s3", "c@example.com", "en", "morning", "import", null)).toThrow(/CHECK/);
    const bad = [
      "UPDATE subscribers SET status = 'bounced'",
      "UPDATE subscribers SET bounces_in_a_row = -1",
      "INSERT INTO sends (id, kind, created_at) VALUES ('m', 'digest', 0)",
      "INSERT INTO sends (id, kind, status, created_at) VALUES ('m', 'notice', 'draft', 0)",
      "INSERT INTO deliveries (send_id, subscriber_id, status, updated_at) VALUES ('m', 's', 'lost', 0)",
    ];
    add.run("s4", "d@example.com", "en", "morning", "form", null);
    for (const q of bad) expect(() => sqlite.run(q)).toThrow(/CHECK/);
  });

  test("an edition is sent once per day; hand-written emails have no edition day", () => {
    const sqlite = migratedPrivate();
    const add = sqlite.query(
      "INSERT INTO sends (id, kind, edition_key, created_at) VALUES (?1, ?2, ?3, 0)",
    );
    add.run("m1", "morning", "2026-11-23");
    expect(() => add.run("m2", "morning", "2026-11-23")).toThrow(/UNIQUE/);
    add.run("w1", "weekly", "2026-11-23");
    expect(() => add.run("m3", "morning", null)).toThrow(/CHECK/);
    expect(() => add.run("n1", "notice", "2026-11-23")).toThrow(/CHECK/);
    add.run("n2", "notice", null);
    add.run("n3", "notice", null);
  });

  test("the same send never reaches the same person twice", () => {
    const add = migratedPrivate().query(
      "INSERT INTO deliveries (send_id, subscriber_id, updated_at) VALUES (?1, ?2, 0)",
    );
    add.run("m1", "s1");
    expect(() => add.run("m1", "s1")).toThrow(/UNIQUE/);
    add.run("m1", "s2");
    add.run("m2", "s1");
  });
});
