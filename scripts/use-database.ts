/**
 * Points both Workers at your own content database (#94,
 * `docs/deploy-cloudflare.md`). Both `wrangler.jsonc` files name the
 * database bound as `DB` by its ID, and the IDs checked in are this
 * project's own, which no other account has.
 *
 * Usage, from the repository root:
 *   bun x --bun wrangler d1 list --json | bun scripts/use-database.ts
 *
 * It reads the database name from the `DB` entry of `d1_databases` in
 * `apps/pipeline/wrangler.jsonc` (`bd-content` unless you renamed it), takes
 * that database's ID from wrangler's list on stdin, and writes it into the
 * top-level `DB` entry of `apps/pipeline/wrangler.jsonc` and
 * `apps/web/wrangler.jsonc`. Both files must name the same database. The
 * `previews` blocks are left as they are: `wrangler deploy` does not read
 * them. Nothing else in the files changes, comments included.
 */
import { join } from "node:path";

export const BINDING = "DB";
export const CONFIGS = ["apps/pipeline/wrangler.jsonc", "apps/web/wrangler.jsonc"] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

interface D1Entry {
  binding?: unknown;
  database_name?: unknown;
  database_id?: unknown;
}

/** The top-level `DB` entry of a wrangler.jsonc; throws when it has none. */
function entryOf(text: string): { name: string; id: string } {
  const config = Bun.JSONC.parse(text) as { d1_databases?: D1Entry[] };
  const entry = (config.d1_databases ?? []).find((d) => d.binding === BINDING);
  if (!entry) throw new Error(`no top-level d1_databases entry with binding ${BINDING}`);
  const { database_name: name, database_id: id } = entry;
  if (typeof name !== "string" || name === "") {
    throw new Error(`the ${BINDING} entry has no database_name`);
  }
  if (typeof id !== "string" || id === "") {
    throw new Error(`the ${BINDING} entry of ${name} has no database_id`);
  }
  return { name, id };
}

/** The database name a wrangler.jsonc binds as `DB`. */
export function databaseName(text: string): string {
  return entryOf(text).name;
}

/** The ID of the database `name` in `wrangler d1 list --json` output; throws when it is not there. */
export function databaseId(listOutput: string, name: string): string {
  const start = listOutput.indexOf("[");
  if (start < 0) throw new Error("no JSON list on stdin: pipe `wrangler d1 list --json` into it");
  const list: unknown = JSON.parse(listOutput.slice(start));
  if (!Array.isArray(list)) throw new Error("stdin is not a list of databases");
  const found = list.find(
    (d): d is { uuid: string } =>
      typeof d === "object" && d !== null && (d as { name?: unknown }).name === name,
  );
  if (!found) {
    throw new Error(
      `this account has no database named ${name}: run \`wrangler d1 create ${name}\` first`,
    );
  }
  if (typeof found.uuid !== "string" || !UUID.test(found.uuid)) {
    throw new Error(`the database ${name} has no ID in the list`);
  }
  return found.uuid;
}

/** `text` (a wrangler.jsonc) with the top-level `DB` entry's ID set to `id`. */
export function withDatabaseId(text: string, id: string): string {
  const { id: old } = entryOf(text);
  if (old === id) return text;
  const quoted = `"${old}"`;
  const count = text.split(quoted).length - 1;
  if (count !== 1)
    throw new Error(`expected the ID ${old} once in the file, found it ${count} times`);
  return text.replace(quoted, `"${id}"`);
}

/** The new texts of `configs` (path -> text), each bound to the database `listOutput` names. */
export function useDatabase(
  configs: Record<string, string>,
  listOutput: string,
): { name: string; id: string; texts: Record<string, string> } {
  const names = Object.entries(configs).map(([path, text]) => [path, databaseName(text)]);
  const name = names[0]?.[1];
  if (name === undefined) throw new Error("no configuration to change");
  const other = names.find(([, n]) => n !== name);
  if (other) {
    throw new Error(
      `${names[0]?.[0]} binds ${name} but ${other[0]} binds ${other[1]}: name the same database in both`,
    );
  }
  const id = databaseId(listOutput, name);
  const texts = Object.fromEntries(
    Object.entries(configs).map(([path, text]) => [path, withDatabaseId(text, id)]),
  );
  return { name, id, texts };
}

if (import.meta.main) {
  const root = join(import.meta.dir, "..");
  try {
    const configs: Record<string, string> = {};
    for (const path of CONFIGS) configs[path] = await Bun.file(join(root, path)).text();
    const { name, id, texts } = useDatabase(configs, await Bun.stdin.text());
    for (const [path, text] of Object.entries(texts)) await Bun.write(join(root, path), text);
    console.log(`${CONFIGS.join(" and ")} now bind ${name} ${id}`);
  } catch (err) {
    console.error(`use-database: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
