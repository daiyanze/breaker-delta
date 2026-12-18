/**
 * The public data export (M4-12, #85): the content database as files, by a
 * table allow-list, and back.
 *
 * - `exportFiles(db)` turns a content database into files: `manifest.json`
 *   (format, migrations applied, row counts) and one `tables/<name>.jsonl`
 *   per allowed table that the database's applied migrations create, one
 *   JSON object per row, in a fixed order so an unchanged table gives the
 *   same bytes.
 * - `restoreFiles(db, read)` rebuilds a content database from those files:
 *   the migrations the manifest names are applied first (the schema comes
 *   from `packages/db/migrations`, never from the export), then the rows.
 *
 * What is public is decided here and nowhere else:
 *
 * - `TABLES` lists every content table that goes out; `LEFT_OUT` lists
 *   every one that does not, with the reason. A test fails when a migration
 *   adds a table that is in neither list, so a new table is never published
 *   by default.
 * - `REDACT` blanks columns of an allowed table: desk editors' ids (an email
 *   or a proxy's user name) become "desk"; error messages, which can quote a
 *   server, and echo excerpts, fetched text the site never shows, become
 *   null.
 * - A test pins every allowed table's columns, so a column added later is
 *   a decision too, not published by default.
 *
 * Only the content database is read. The private database (subscribers,
 * sends, deliveries) is a different file and a different D1 database; this
 * code never opens it.
 */
import { Database as SQLite } from "bun:sqlite";
import { migrate } from "../apps/pipeline/src/local/migrate.ts";
import { MIGRATIONS } from "../apps/pipeline/src/local/migrations.ts";

/** Bump when the files' shape changes in a way an older restore cannot read. */
export const FORMAT = 1;

/** The content tables that go out, in the order they are restored. */
export const TABLES = [
  "settings",
  "settings_history",
  "source_groups",
  "source_facts",
  "source_texts",
  "source_members",
  "runs",
  "run_steps",
  "scan_results",
  "echoes",
  "echo_metrics",
  "topics",
  "topic_aliases",
  "topic_edits",
  // Attention rounds (#675): scores and model names, no text; compute reads them.
  "topic_attention",
  "image_hides",
  "wave_points",
  // ADR 0038: radar's results and delivery record; numbers and ids, no text.
  "event_points",
  "event_deliveries",
  "summaries",
  "summary_texts",
  "summary_evidence",
  "events",
  "predictions",
  "verdicts",
  "evidence",
  "review_attempts",
  "corrections",
  "correction_texts",
] as const;

/** The content tables that stay private, each with its reason. */
export const LEFT_OUT: Readonly<Record<string, string>> = {
  model_calls: "provider usage and costs, for the owner (ADR 0019)",
  model_jobs: "the job queue's working state, ids and times only (ADR 0025)",
  assign_jobs: "the assign job queue's working state, ids and times only (ADR 0030)",
  desk_audit: "who did what on the desk, by editor id",
  setup_steps: "this install's first-run setup",
  _migrations: "local bookkeeping; the manifest names the migrations instead",
  d1_migrations: "D1's bookkeeping, in a database from wrangler d1 export; as _migrations",
};

const DESK = "desk";
/** Keeps "pipeline" (the pipeline's own edits), hides who the editor was. */
const editor = (v: unknown) => (v === null || v === "pipeline" ? v : DESK);
const blank = () => null;

/** Columns of allowed tables that go out changed. */
export const REDACT: Readonly<Record<string, Readonly<Record<string, (v: unknown) => unknown>>>> = {
  topic_edits: { editor },
  image_hides: { editor },
  verdicts: { editor },
  corrections: { editor },
  // The latest retry's editor (#453): who it was stays in desk_audit, which is left out.
  runs: { retried_by: editor },
  // Fetched article text the site never shows: not republished.
  echoes: { excerpt: blank },
  run_steps: { error: blank },
  scan_results: { error: blank },
};

export interface Manifest {
  format: number;
  migrations: string[];
  tables: Record<string, { rows: number }>;
}

type Row = Record<string, unknown>;

function columns(db: SQLite, table: string): string[] {
  return (db.query(`PRAGMA table_info("${table}")`).all() as { name: string }[]).map((c) => c.name);
}

function primaryKey(db: SQLite, table: string): string[] {
  const info = db.query(`PRAGMA table_info("${table}")`).all() as { name: string; pk: number }[];
  return info
    .filter((c) => c.pk > 0)
    .sort((a, b) => a.pk - b.pk)
    .map((c) => c.name);
}

function encode(value: unknown): unknown {
  if (value instanceof Uint8Array) return { $base64: Buffer.from(value).toString("base64") };
  if (typeof value === "bigint") return Number(value);
  return value;
}

function decode(value: unknown): unknown {
  if (value !== null && typeof value === "object" && "$base64" in value) {
    return Buffer.from(String((value as { $base64: string }).$base64), "base64");
  }
  return value;
}

/**
 * The migrations applied to `db`: local mode records them in `_migrations`
 * (`migrate.ts`), D1 in `d1_migrations` (a `wrangler d1 export` keeps it).
 */
export function appliedMigrations(db: SQLite): string[] {
  for (const table of ["_migrations", "d1_migrations"]) {
    const exists = db
      .query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1")
      .get(table);
    if (exists) {
      return (
        db.query(`SELECT name FROM "${table}" ORDER BY name`).all() as { name: string }[]
      ).map((r) => r.name);
    }
  }
  throw new Error("no migrations table (_migrations or d1_migrations): not a content database");
}

/**
 * The tables the given migrations create, read from a scratch database they
 * are applied to. Throws on a migration this checkout does not have.
 */
function tablesCreatedBy(applied: readonly string[]): Set<string> {
  const known = new Set(MIGRATIONS.map((m) => m.name));
  const missing = applied.filter((m) => !known.has(m));
  if (missing.length > 0) {
    throw new Error(
      `the database has migrations this checkout does not have: ${missing.join(", ")}`,
    );
  }
  const wanted = new Set(applied);
  const scratch = new SQLite(":memory:");
  try {
    migrate(
      scratch,
      MIGRATIONS.filter((m) => wanted.has(m.name)),
    );
    return new Set(
      (
        scratch.query("SELECT name FROM sqlite_master WHERE type = 'table'").all() as {
          name: string;
        }[]
      ).map((r) => r.name),
    );
  } finally {
    scratch.close();
  }
}

/** The export's files, by path, from a content database. */
export function exportFiles(db: SQLite): Map<string, string> {
  const files = new Map<string, string>();
  const manifest: Manifest = {
    format: FORMAT,
    migrations: appliedMigrations(db),
    tables: {},
  };
  // A database on an older schema (production before its pending
  // migrations are applied) lacks the later tables: those are left out, and
  // the manifest's migrations rebuild that same schema on restore. A table
  // its applied migrations create but the database lacks is an error.
  const expected = tablesCreatedBy(manifest.migrations);
  for (const table of TABLES) {
    if (!expected.has(table)) continue;
    const cols = columns(db, table);
    if (cols.length === 0) {
      throw new Error(`${table} is missing, though the migrations applied create it`);
    }
    const key = primaryKey(db, table);
    // Rows in a fixed order: by primary key, else by every column.
    const order = (key.length > 0 ? key : cols).map((c) => `"${c}"`).join(", ");
    const redact = REDACT[table] ?? {};
    const rows = db.query(`SELECT * FROM "${table}" ORDER BY ${order}`).all() as Row[];
    const lines = rows.map((row) => {
      const out: Row = {};
      for (const c of cols) {
        const fn = redact[c];
        out[c] = encode(fn ? fn(row[c]) : row[c]);
      }
      return JSON.stringify(out);
    });
    files.set(`tables/${table}.jsonl`, lines.length > 0 ? `${lines.join("\n")}\n` : "");
    manifest.tables[table] = { rows: rows.length };
  }
  files.set("manifest.json", `${JSON.stringify(manifest, null, 2)}\n`);
  return files;
}

/**
 * Rebuilds a content database from an export into `db`, which must be new
 * and empty. `read` returns a file's text by its path in the export.
 */
export function restoreFiles(db: SQLite, read: (path: string) => string): Manifest {
  const manifest = JSON.parse(read("manifest.json")) as Manifest;
  if (manifest.format !== FORMAT) {
    throw new Error(`export format ${manifest.format}; this restore reads format ${FORMAT}`);
  }
  const known = new Set(MIGRATIONS.map((m) => m.name));
  const missing = manifest.migrations.filter((m) => !known.has(m));
  if (missing.length > 0) {
    throw new Error(
      `the export needs migrations this checkout does not have: ${missing.join(", ")}`,
    );
  }
  // The schema the export was made on: its migrations, not later ones.
  const wanted = new Set(manifest.migrations);
  migrate(
    db,
    MIGRATIONS.filter((m) => wanted.has(m.name)),
  );
  db.transaction(() => {
    for (const table of TABLES) {
      if (!(table in manifest.tables)) continue;
      const text = read(`tables/${table}.jsonl`);
      const cols = columns(db, table);
      // The settings seed may already be there from a migration.
      db.run(`DELETE FROM "${table}"`);
      const insert = db.query(
        `INSERT INTO "${table}" (${cols.map((c) => `"${c}"`).join(", ")}) VALUES (${cols
          .map((_, i) => `?${i + 1}`)
          .join(", ")})`,
      );
      let n = 0;
      for (const line of text.split("\n")) {
        if (line === "") continue;
        const row = JSON.parse(line) as Row;
        insert.run(...(cols.map((c) => decode(row[c] ?? null)) as never[]));
        n++;
      }
      const expected = manifest.tables[table]?.rows ?? 0;
      if (n !== expected)
        throw new Error(`${table}: ${n} rows read, the manifest says ${expected}`);
    }
  })();
  return manifest;
}
