/** The content database's file in local mode, and a read-only handle on it (ADR 0021, section 6). */
import { Database as SQLite } from "bun:sqlite";
import { statSync } from "node:fs";
import { join } from "node:path";
import type { Database } from "@bd/ports";
import { sqliteDatabase } from "./database.ts";

/** The content database's file name in a data folder. */
export const CONTENT_FILE = "content.db";

export interface ReadOnlyContent {
  /**
   * The content database, opened read-only at the first call that finds the
   * file and kept; null while there is none. Throws when it cannot be opened
   * or its first page cannot be read; no handle is kept then, and the next
   * call tries again.
   */
  open(): Database | null;
  /** Closes the handle, if any: no file of the folder stays open. The next `open()` opens again. */
  close(): void;
}

/**
 * The content database of a data folder that the pipeline writes. SQLite
 * refuses every write to it (invariant 7), and the file is never made here.
 * Not refused: a statement that writes elsewhere, such as `VACUUM INTO` a new
 * file or a temporary table. A WAL file with no `-wal` beside it is a throw
 * on Apple's SQLite, 3.51 (ADR 0021, P3), until a writer opens it; SQLite
 * 3.53 makes `-wal` and `-shm` and reads. Both, run on macOS, read one whose
 * writer ended, whether it closed it or was killed.
 */
export function readOnlyContent(dataDir: string): ReadOnlyContent {
  const path = join(dataDir, CONTENT_FILE);
  let kept: { sqlite: SQLite; db: Database } | null = null;
  return {
    open() {
      if (kept) return kept.db;
      if (!statSync(path, { throwIfNoEntry: false })) return null;
      const sqlite = new SQLite(path, { readonly: true });
      try {
        sqlite.exec("PRAGMA busy_timeout = 5000");
        // Opening reads nothing; this reads the first page.
        sqlite.query("PRAGMA schema_version").get();
      } catch (err) {
        sqlite.close(true);
        throw err;
      }
      kept = { sqlite, db: sqliteDatabase(sqlite) };
      return kept.db;
    },
    close() {
      const open = kept;
      kept = null;
      // `close()` would leave the files open until the statements are collected.
      open?.sqlite.close(true);
    },
  };
}
