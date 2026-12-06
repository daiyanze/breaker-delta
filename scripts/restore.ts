/**
 * `bun run restore`: rebuild a content database from a public data export
 * (#85, `data-export.ts`).
 *
 * Usage:
 *   bun run restore --from <export folder> --data-dir <dir>
 *
 * `<export folder>` is a checkout of the public data repository. Writes
 * `<dir>/content.db`, which must not exist yet. The schema comes from this
 * checkout's migrations (the ones the export names), the rows from the
 * export. Local mode then runs over `<dir>` as over any data folder.
 */
import { Database as SQLite } from "bun:sqlite";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { restoreFiles } from "./data-export.ts";

export function main(argv: readonly string[]): number {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      from: { type: "string" },
      "data-dir": { type: "string" },
      help: { type: "boolean" },
    },
  });
  if (values.help || !values.from || !values["data-dir"]) {
    console.log("usage: bun run restore --from <export folder> --data-dir <dir>");
    return values.help ? 0 : 2;
  }
  const from = resolve(values.from);
  const dataDir = resolve(values["data-dir"]);
  const dbPath = join(dataDir, "content.db");
  if (existsSync(dbPath)) {
    console.error(`restore: ${dbPath} exists; restore writes a new database only`);
    return 2;
  }
  mkdirSync(dataDir, { recursive: true });
  const db = new SQLite(dbPath, { create: true });
  try {
    const manifest = restoreFiles(db, (path) => readFileSync(join(from, path), "utf8"));
    const rows = Object.values(manifest.tables).reduce((n, t) => n + t.rows, 0);
    console.log(
      `restore: ${dbPath}: ${Object.keys(manifest.tables).length} tables, ${rows} rows, ${manifest.migrations.length} migrations`,
    );
    db.close();
    return 0;
  } catch (err) {
    db.close();
    rmSync(dbPath, { force: true });
    console.error(`restore: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
