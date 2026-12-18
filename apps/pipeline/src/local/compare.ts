/**
 * The comparison report (ADR 0038) on a local SQLite file or a D1 export.
 * The input is only read: a file is copied into memory, an export is loaded
 * into memory and brought to the current schema with the migrations it
 * lacks (its `d1_migrations` names which it has). The replays write to
 * in-memory copies only (`compareAlgorithms` in `../core/compare.ts`).
 */
import { Database as SQLite } from "bun:sqlite";
import { drizzleOver } from "@bd/db";
import { sqliteDatabase } from "@bd/db/bun";
import { type ComparisonReport, compareAlgorithms, type ReplayOptions } from "../core/compare.ts";
import { migrate } from "./migrate.ts";

type Opts = ReplayOptions;

/** An in-memory copy of a database (a WAL file's header set back to rollback, as `rebuild`). */
function copyOf(db: SQLite): SQLite {
  const image = db.serialize();
  image[18] = 1;
  image[19] = 1;
  return SQLite.deserialize(image);
}

/** Loads a D1 export into memory and applies the migrations it lacks. */
export function loadExport(text: string): SQLite {
  const db = new SQLite(":memory:");
  db.exec(text);
  const fromD1 = db
    .query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'd1_migrations'")
    .get();
  if (fromD1) {
    db.exec(
      "CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)",
    );
    db.exec(
      "INSERT OR IGNORE INTO _migrations (name, applied_at) SELECT name, 0 FROM d1_migrations",
    );
  }
  migrate(db);
  return db;
}

async function compareIn(stored: SQLite, opts: Opts): Promise<ComparisonReport> {
  const scratch = copyOf(stored);
  const open = copyOf(stored);
  try {
    return await compareAlgorithms(
      drizzleOver(sqliteDatabase(stored)),
      drizzleOver(sqliteDatabase(scratch)),
      drizzleOver(sqliteDatabase(open)),
      opts,
    );
  } finally {
    scratch.close();
    open.close();
  }
}

/** The report over a content database file, which is only read. */
export async function compareFile(path: string, opts: Opts = {}): Promise<ComparisonReport> {
  const file = new SQLite(path, { readonly: true });
  const stored = copyOf(file);
  file.close();
  try {
    migrate(stored);
    return await compareIn(stored, opts);
  } finally {
    stored.close();
  }
}

/** The report over a D1 export's SQL text. */
export async function compareExport(text: string, opts: Opts = {}): Promise<ComparisonReport> {
  const stored = loadExport(text);
  try {
    return await compareIn(stored, opts);
  } finally {
    stored.close();
  }
}
