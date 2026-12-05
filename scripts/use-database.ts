/**
 * Points both Workers at your own content database (#94,
 * `docs/deploy-cloudflare.md`). Both `wrangler.jsonc` files name the
 * database `bd-content` by its ID, and the IDs checked in are this
 * project's own, which no other account has.
 *
 * Usage, from the repository root:
 *   bun x --bun wrangler d1 list --json | bun scripts/use-database.ts
 *
 * It reads wrangler's list of databases from stdin, takes the one named
 * `bd-content`, and writes its ID into the top-level `d1_databases` entry of
 * `apps/pipeline/wrangler.jsonc` and `apps/web/wrangler.jsonc`. The
 * `previews` blocks are left as they are: `wrangler deploy` does not read
 * them. Nothing else in the files changes, comments included.
 */
import { join } from "node:path";

export const DATABASE_NAME = "bd-content";
export const CONFIGS = ["apps/pipeline/wrangler.jsonc", "apps/web/wrangler.jsonc"] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

interface D1Entry {
  database_name?: unknown;
  database_id?: unknown;
}

/** The ID of `bd-content` in `wrangler d1 list --json` output; throws when it is not there. */
export function databaseId(listOutput: string): string {
  const start = listOutput.indexOf("[");
  if (start < 0) throw new Error("no JSON list on stdin: pipe `wrangler d1 list --json` into it");
  const list: unknown = JSON.parse(listOutput.slice(start));
  if (!Array.isArray(list)) throw new Error("stdin is not a list of databases");
  const found = list.find(
    (d): d is { uuid: string } =>
      typeof d === "object" && d !== null && (d as { name?: unknown }).name === DATABASE_NAME,
  );
  if (!found) {
    throw new Error(
      `this account has no database named ${DATABASE_NAME}: run \`wrangler d1 create ${DATABASE_NAME}\` first`,
    );
  }
  if (typeof found.uuid !== "string" || !UUID.test(found.uuid)) {
    throw new Error(`the database ${DATABASE_NAME} has no ID in the list`);
  }
  return found.uuid;
}

/** `text` (a wrangler.jsonc) with the top-level `bd-content` entry's ID set to `id`. */
export function withDatabaseId(text: string, id: string): string {
  const config = Bun.JSONC.parse(text) as { d1_databases?: D1Entry[] };
  const entry = (config.d1_databases ?? []).find((d) => d.database_name === DATABASE_NAME);
  if (!entry) throw new Error(`no top-level d1_databases entry named ${DATABASE_NAME}`);
  const old = entry.database_id;
  if (typeof old !== "string" || old === "") {
    throw new Error(`the ${DATABASE_NAME} entry has no database_id`);
  }
  if (old === id) return text;
  const quoted = `"${old}"`;
  const count = text.split(quoted).length - 1;
  if (count !== 1)
    throw new Error(`expected the ID ${old} once in the file, found it ${count} times`);
  return text.replace(quoted, `"${id}"`);
}

if (import.meta.main) {
  const root = join(import.meta.dir, "..");
  try {
    const id = databaseId(await Bun.stdin.text());
    for (const path of CONFIGS) {
      const file = join(root, path);
      await Bun.write(file, withDatabaseId(await Bun.file(file).text(), id));
    }
    console.log(`${CONFIGS.join(" and ")} now bind ${DATABASE_NAME} ${id}`);
  } catch (err) {
    console.error(`use-database: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
