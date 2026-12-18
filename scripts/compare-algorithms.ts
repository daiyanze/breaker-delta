/**
 * `bun scripts/compare-algorithms.ts`: the comparison report of ADR 0038.
 * Replays the same data under the old wave rules (v2) and radar's event
 * model, and prints waves formed, hours to wave, lead over mainstream news,
 * final states, and the 10 topics that differ most, by id and state only
 * (`apps/pipeline/src/core/compare.ts`).
 *
 * Usage:
 *   bun scripts/compare-algorithms.ts                      # <BD_DATA_DIR or .bd-data>/content.db
 *   bun scripts/compare-algorithms.ts --db path/content.db
 *   bun scripts/compare-algorithms.ts --sql bd-content.sql # `wrangler d1 export bd-content --output bd-content.sql`
 *   bun scripts/compare-algorithms.ts --fixtures           # recorded fixtures: no echo is stale
 *   bun scripts/compare-algorithms.ts --sql f.sql --no-gate # data from before the attention gate
 *   bun scripts/compare-algorithms.ts --out report.md
 *
 * The input is only read. A database file is copied into memory; an export
 * is loaded into memory and brought to the current schema with the
 * migrations it lacks (its `d1_migrations` names which it has). The replays
 * write to in-memory copies only. The output holds topic ids, states and
 * numbers, never fetched text (invariant 6), so it may be pasted anywhere.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { formatReport } from "../apps/pipeline/src/core/compare.ts";
import { compareExport, compareFile } from "../apps/pipeline/src/local/compare.ts";

export interface Io {
  out(line: string): void;
  env: Record<string, string | undefined>;
}

const defaultIo: Io = { out: (line) => console.log(line), env: process.env };

export const HELP = `bun scripts/compare-algorithms.ts [options]

Replay v2 and radar's event model over the same data and compare them (ADR 0038).
Prints topic ids, states and numbers only.

Options:
  --data-dir <dir>   local-mode data (default: BD_DATA_DIR, else .bd-data): <dir>/content.db
  --db <file>        a content database file
  --sql <file>       a D1 export (wrangler d1 export bd-content --output <file>)
  --fixtures         the data came from recorded fixtures: ignore source dates
  --no-gate          the data predates the attention gate (#675): replay both without it
  --out <file>       also write the report to this file
  --help             this text
`;

/** Runs the command; resolves to the exit code. */
export async function main(argv: readonly string[], io: Io = defaultIo): Promise<number> {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      "data-dir": { type: "string" },
      db: { type: "string" },
      sql: { type: "string" },
      fixtures: { type: "boolean" },
      "no-gate": { type: "boolean" },
      out: { type: "string" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    io.out(HELP);
    return 0;
  }
  const opts = {
    ...(values.fixtures ? { ignoreSourceDates: true } : {}),
    ...(values["no-gate"] ? { noGate: true } : {}),
  };
  let result: Awaited<ReturnType<typeof compareFile>>;
  if (values.sql) {
    const path = resolve(values.sql);
    if (!existsSync(path)) {
      io.out(`no export at ${path}`);
      return 2;
    }
    result = await compareExport(readFileSync(path, "utf8"), opts);
  } else {
    const path = values.db
      ? resolve(values.db)
      : join(resolve(values["data-dir"] ?? io.env.BD_DATA_DIR ?? ".bd-data"), "content.db");
    if (!existsSync(path)) {
      io.out(`no database at ${path}`);
      return 2;
    }
    result = await compareFile(path, opts);
  }
  const text = formatReport(result);
  io.out(text);
  if (values.out) writeFileSync(resolve(values.out), text);
  return 0;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
