/**
 * Helper for the export checks (not a check). Usage:
 *   bun compare.ts <original data dir> <rebuilt data dir>
 *
 * 1. Schema: the rebuilt `content.db` has every table of the original with
 *    the same columns, and every migration the original recorded, so the
 *    pipeline can keep writing to it.
 * 2. What a reader sees: the real local site (`startSite`, the same site core
 *    the Cloudflare Worker runs) is started once over each folder, and every
 *    page and API answer below must be the same, status and body: the front
 *    page in each language, every topic page, the changes, echoes, record and
 *    sources pages, every source page, the feed, the sitemap, and the
 *    `/api/v1` board, changes, record and topics, with each site's own origin
 *    (it differs by port) read as one placeholder. Both sites read the same
 *    clock; a page that differs is read again from the original, in case a
 *    minute turned between the two reads.
 *
 * Prints one JSON line: { ok, pages, topics, problems }.
 */
import { Database as SQLite } from "bun:sqlite";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { startSite } from "../../apps/web/src/local/index.ts";

const [origDir, rebuiltDir] = process.argv.slice(2);
if (!origDir || !rebuiltDir) throw new Error("usage: bun compare.ts <original> <rebuilt>");
const problems: string[] = [];
const done = (extra: Record<string, unknown> = {}) => {
  process.stdout.write(`${JSON.stringify({ ok: problems.length === 0, problems, ...extra })}\n`);
  process.exit(0);
};

const rebuiltPath = join(rebuiltDir, "content.db");
if (!existsSync(rebuiltPath)) {
  problems.push(`no content.db in the rebuilt data folder`);
  done();
}

const orig = new SQLite(join(origDir, "content.db"), { readonly: true });
const rebuilt = new SQLite(rebuiltPath, { readonly: true });
const tables = (db: SQLite) =>
  (
    db
      .query("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all() as { name: string }[]
  ).map((t) => t.name);
const columns = (db: SQLite, table: string) =>
  (db.query(`PRAGMA table_info("${table}")`).all() as { name: string }[]).map((c) => c.name).sort();
const rebuiltTables = new Set(tables(rebuilt));
for (const t of tables(orig)) {
  if (!rebuiltTables.has(t)) {
    problems.push(`table ${t} is missing from the rebuilt database`);
    continue;
  }
  const a = columns(orig, t).join(",");
  const b = columns(rebuilt, t).join(",");
  if (a !== b) problems.push(`table ${t} has columns [${b}], not [${a}]`);
}
if (rebuiltTables.has("_migrations")) {
  const names = (db: SQLite) =>
    new Set(
      (db.query("SELECT name FROM _migrations").all() as { name: string }[]).map((r) => r.name),
    );
  const have = names(rebuilt);
  for (const n of names(orig)) if (!have.has(n)) problems.push(`migration ${n} is not recorded`);
}

const slugs = (orig.query("SELECT slug FROM topics ORDER BY slug").all() as { slug: string }[]).map(
  (r) => r.slug,
);
const groups = (
  orig.query("SELECT id FROM source_groups ORDER BY id").all() as { id: string }[]
).map((r) => r.id);
orig.close();
rebuilt.close();
if (problems.length > 0) done();

const paths = [
  "/",
  "/zh/",
  "/ja/",
  "/changes",
  "/zh/changes",
  "/echoes",
  "/record",
  "/sources",
  "/feed.xml",
  "/sitemap.xml",
  ...slugs.map((s) => `/topic/${encodeURIComponent(s)}`),
  ...groups.map((g) => `/sources/${encodeURIComponent(g)}`),
  "/api/v1/board",
  "/api/v1/changes",
  "/api/v1/record",
  ...slugs.slice(0, 15).map((s) => `/api/v1/topics/${encodeURIComponent(s)}`),
];

const quiet = () => {};
const a = startSite({ port: 0, vars: {}, dataDir: origDir, log: quiet });
const b = startSite({ port: 0, vars: {}, dataDir: rebuiltDir, log: quiet });
const read = async (base: string, path: string) => {
  const res = await fetch(`${base}${path}`, { redirect: "manual" });
  // Absolute links name the site's own origin, which differs by port.
  const text = `${res.status}\n${res.headers.get("location") ?? ""}\n${await res.text()}`;
  return text.replaceAll(base, "ORIGIN");
};
let topicPages = 0;
try {
  const front = await read(a.url, "/");
  if (!front.startsWith("200") || !front.includes('href="/topic/')) {
    problems.push("the original front page shows no topic: nothing to compare");
  }
  for (const path of paths) {
    const first = await read(a.url, path);
    const got = await read(b.url, path);
    if (path.startsWith("/topic/") && first.startsWith("200")) topicPages++;
    if (got === first) continue;
    const again = await read(a.url, path);
    if (got === again) continue;
    problems.push(
      `${path}: the rebuilt site answers ${got.split("\n")[0]} (${got.length} chars), the original ${again.split("\n")[0]} (${again.length} chars)`,
    );
  }
  if (topicPages === 0)
    problems.push("no topic page of the original answers 200: nothing to compare");
} finally {
  await a.stop();
  await b.stop();
}
done({ pages: paths.length, topics: topicPages });
