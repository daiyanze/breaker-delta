/**
 * Criterion 5, on the real surface: both Workers as wrangler built them, run
 * in the Workers runtime (miniflare, no account), each with the D1 bindings
 * its own wrangler.jsonc names, pointed at one database. The pipeline's cron
 * runs; then bd-web's front page must come from that database: not the
 * placeholder, not fixtures, and a site name stored in the shared database
 * after the run is in its `<title>`.
 *
 * Usage: bun acceptance/wire-site/built-workers.ts <built pipeline dir> <built web dir>
 * Prints one line per finding; exits 1 when one fails.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { convertV4MiniflareOptions, Miniflare, Response as MiniflareResponse } from "miniflare";

const root = join(import.meta.dir, "..", "..");
const [pipelineDir, webDir] = [resolve(process.argv[2] ?? ""), resolve(process.argv[3] ?? "")];

interface Config {
  name: string;
  compatibility_date: string;
  d1_databases?: { binding: string; database_name: string; database_id: string }[];
  r2_buckets?: { binding: string }[];
}
const read = (app: string) =>
  Bun.JSONC.parse(readFileSync(join(root, "apps", app, "wrangler.jsonc"), "utf8")) as Config;
const pipeline = read("pipeline");
const web = read("web");

const failures: string[] = [];
function record(name: string, ok: boolean, note = "") {
  console.log(`[wire-site] ${ok ? "PASS" : "FAIL"} ${name}${note ? `: ${note}` : ""}`);
  if (!ok) failures.push(name);
}

const shared = pipeline.d1_databases?.find((d) => d.binding === "DB");
const webDb = web.d1_databases?.find((d) => d.binding === "DB");
record(
  "bd-web's wrangler.jsonc binds DB to the database bd-pipeline binds",
  shared !== undefined &&
    webDb?.database_id === shared.database_id &&
    webDb.database_name === shared.database_name,
  JSON.stringify(web.d1_databases ?? null),
);
if (!shared || !webDb) {
  console.log("[wire-site] FAIL: bd-web binds no DB");
  process.exit(1);
}

function statements(sql: string): string[] {
  return sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

const script = readdirSync(pipelineDir).find((f) => f.endsWith(".js"));
const webScript = readdirSync(webDir).find((f) => f.endsWith(".js"));
if (!script || !webScript) throw new Error("no built Worker");
const TYPES = { wasm: "CompiledWasm", ttf: "Data", svg: "Text" } as const;
const modules = [
  { type: "ESModule" as const, path: join(pipelineDir, script) },
  ...readdirSync(pipelineDir).flatMap((file) => {
    const type = TYPES[file.split(".").at(-1) as keyof typeof TYPES];
    return type === undefined ? [] : [{ type, path: join(pipelineDir, file) }];
  }),
];
const d1For = (config: Config) =>
  Object.fromEntries((config.d1_databases ?? []).map((d) => [d.binding, d.database_id]));

const mf = new Miniflare(
  convertV4MiniflareOptions({
    workers: [
      {
        name: pipeline.name,
        modules,
        modulesRoot: pipelineDir,
        compatibilityDate: pipeline.compatibility_date,
        d1Databases: d1For(pipeline),
        r2Buckets: (pipeline.r2_buckets ?? []).map((r) => r.binding),
        outboundService: () => new MiniflareResponse("no network", { status: 404 }),
      },
      {
        name: web.name,
        modules: true,
        modulesRoot: webDir,
        scriptPath: join(webDir, webScript),
        compatibilityDate: web.compatibility_date,
        d1Databases: d1For(web),
      },
    ],
  }),
);
try {
  const db = await mf.getD1Database("DB", pipeline.name);
  const dir = join(root, "packages", "db", "migrations");
  for (const f of readdirSync(dir)
    .filter((n) => n.endsWith(".sql"))
    .sort()) {
    for (const sql of statements(readFileSync(join(dir, f), "utf8"))) await db.prepare(sql).run();
  }
  const cron = await (await mf.getWorker(pipeline.name)).scheduled({ cron: "*/15 * * * *" });
  const run = await db.prepare("SELECT status FROM runs").first<{ status: string }>();
  record("the cron ran a run", cron.outcome === "ok" && run?.status === "done", run?.status);

  const site = await mf.getWorker(web.name);
  const res = await site.fetch("http://bd.test/", { headers: { "accept-language": "en" } });
  const body = await res.text();
  record(
    "bd-web's front page is 200, not the placeholder and not fixtures",
    res.status === 200 &&
      !body.includes("2.0 scaffold") &&
      !body.includes("Fixture data.") &&
      body.includes("Masthead-name"),
    `${res.status}`,
  );

  const NAME = "Shared Dee One Gazette";
  const updated = await db
    .prepare("UPDATE settings SET json = json_set(json, '$.siteName', ?)")
    .bind(NAME)
    .run();
  if (updated.meta.changes === 0) {
    await db
      .prepare(
        "INSERT INTO settings (id, json, updated_at) VALUES (1, json_object('siteName', ?), 0)",
      )
      .bind(NAME)
      .run();
  }
  const again = await (
    await site.fetch("http://bd.test/", { headers: { "accept-language": "en" } })
  ).text();
  const title = again.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
  record(
    "bd-web reads the database the pipeline writes (a stored site name is its title)",
    title.includes(NAME),
    title,
  );
} catch (err) {
  record("ran to the end", false, err instanceof Error ? err.message : String(err));
} finally {
  await mf.dispose();
}
process.exit(failures.length === 0 ? 0 : 1);
