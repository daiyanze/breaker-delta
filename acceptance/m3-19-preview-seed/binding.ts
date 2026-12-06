/**
 * Criterion 3: "The web Worker's previews have a read-only binding to the
 * preview content database (it never binds the private database,
 * invariant 7)."
 *
 * - The `previews` block of `apps/web/wrangler.jsonc` (what `wrangler
 *   preview` binds) has exactly one database binding: `DB`, the name the
 *   Worker reads, to the database the preview workflow migrates and seeds
 *   (`apps/pipeline/wrangler.preview-db.jsonc`) and the pipeline's previews
 *   write. No other database (private or production) is bound, and the
 *   repository's own rule (`previewViolations`) finds nothing.
 * - Read-only, on the real surface: the Worker, given those bindings over a
 *   seeded preview database (preview.ts), serves every page of the site and
 *   sends only SELECTs; no row changes and the file is unchanged. A write
 *   through the query layer's port over that binding is refused.
 */
import { readOnly } from "../../apps/web/src/queries/context.ts";
import { d1Database } from "../../packages/db/src/d1/index.ts";
import { previewViolations } from "../../scripts/wrangler-previews.ts";
import {
  bootPreview,
  type Preview,
  pipelineConfig,
  productionDbs,
  seededDb,
  webConfig,
} from "./preview.ts";

const problems: string[] = [];
let preview: Preview | undefined;
let pagesServed = 0;
let selects = 0;
try {
  const d1 = webConfig.previews?.d1_databases ?? [];
  const content = d1.filter(
    (e) => e.database_id === seededDb.database_id && e.database_name === seededDb.database_name,
  );
  const pipelinePreview = pipelineConfig.previews?.d1_databases?.[0];
  if (content.length !== 1 || content[0]?.binding !== "DB") {
    problems.push(
      `the web previews do not bind DB to the preview content database ${seededDb.database_name}` +
        ` (they bind: ${JSON.stringify(d1.map((e) => `${e.binding}=${e.database_name}`))})`,
    );
  } else if (pipelinePreview?.database_id !== seededDb.database_id) {
    problems.push("setup: the pipeline's previews write another database than the seeded one");
  }
  const others = d1.filter((e) => !content.includes(e));
  if (others.length > 0) {
    problems.push(
      `the web previews bind another database: ${others.map((e) => e.database_name).join(", ")}`,
    );
  }
  for (const prod of productionDbs) {
    if (
      d1.some((e) => e.database_id === prod.database_id || e.database_name === prod.database_name)
    ) {
      problems.push(`the web previews bind the production database ${prod.database_name}`);
    }
  }
  for (const v of previewViolations({ pipeline: pipelineConfig, web: webConfig })) problems.push(v);

  if (problems.length === 0) {
    preview = await bootPreview();
    const { sqlite, sent } = preview;
    const before = preview.fileHash();
    const slugs = sqlite
      .query("SELECT slug FROM topics")
      .values()
      .map(([s]) => String(s));
    const groups = sqlite
      .query("SELECT DISTINCT group_id FROM echoes")
      .values()
      .map(([g]) => String(g));
    const slots = sqlite
      .query("SELECT slot FROM runs")
      .values()
      .map(([s]) => String(s));
    const paths = [
      "/",
      "/changes",
      "/echoes",
      "/record",
      "/sources",
      "/about",
      "/search?q=text",
      "/feed.xml",
      "/zh/",
      "/ja/echoes",
      ...slugs.map((s) => `/topic/${s}`),
      ...groups.map((g) => `/sources/${g}`),
      ...slots.map((s) => `/edition/${s}`),
    ];
    for (const path of paths) {
      const res = await preview.get(path);
      await res.arrayBuffer();
      // Whether a page renders is criterion 1's; here every request counts,
      // since a page that fails part-way has still read the database.
      pagesServed++;
    }
    const reached = sent.filter((s) => s.database === seededDb.database_name);
    if (reached.length === 0) problems.push("the Worker never read the preview database");
    const writes = reached.filter((s) => !/^\s*select\b/i.test(s.sql));
    selects = reached.length - writes.length;
    if (writes.length > 0) {
      problems.push(
        `the Worker sent ${writes.length} statements that are not SELECT: ${writes[0]?.sql.slice(0, 80)}`,
      );
    }
    if (preview.changesByWorker() !== 0)
      problems.push(`the Worker changed ${preview.changesByWorker()} rows`);
    const port = readOnly(d1Database(preview.env.DB as D1Database));
    const refused = await port.run("DELETE FROM topics").then(
      () => false,
      () => true,
    );
    if (!refused)
      problems.push("a write through the query layer's port over the DB binding was not refused");
    if (preview.fileHash() !== before) problems.push("the preview database file changed");
  }
  if (problems.length === 0) {
    console.log(
      `the web previews bind only DB, read-only, to ${seededDb.database_name}: ${pagesServed} page requests sent ${selects} SELECTs and no write, a write is refused, and no private or production database is bound`,
    );
  }
} catch (err) {
  problems.push((err as Error).message);
} finally {
  preview?.close();
}
if (problems.length > 0) {
  console.log(`FAIL: ${problems.join(" | ")}`);
  process.exit(1);
}
