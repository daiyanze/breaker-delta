/**
 * A fresh preview, offline, from the real configuration and code paths:
 *
 * 1. A fresh preview database: an empty SQLite file, with the migrations of
 *    `apps/pipeline/wrangler.preview-db.jsonc` (its `migrations_dir`) applied
 *    in name order, as `wrangler d1 migrations apply` does.
 * 2. Seeded by the real command the preview workflow runs,
 *    `bun scripts/seed-preview.ts <file>`, and that file executed on it, as
 *    `wrangler d1 execute --file` does.
 * 3. The web Worker (`apps/web/src/cloudflare/worker.ts`, its real `fetch`)
 *    given only the bindings of the `previews` block of
 *    `apps/web/wrangler.jsonc`, as `wrangler preview` gives a Preview. A D1
 *    binding there gets the seeded database only when its `database_id` is
 *    the one the workflow seeded; any other database (the production one
 *    included) does not exist offline and fails every call.
 *
 * Nothing is left behind: the temporary folder is removed by `close()`.
 */
import { Database as SQLite } from "bun:sqlite";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "../..");

/** Where a Preview of the web Worker answers; any origin will do offline. */
export const PREVIEW_ORIGIN = "https://pr-1-bd-web.example.workers.dev";

interface D1Entry {
  binding?: string;
  database_name?: string;
  database_id?: string;
  migrations_dir?: string;
}
interface Wrangler {
  d1_databases?: D1Entry[];
  vars?: Record<string, unknown>;
  previews?: Record<string, unknown> & { d1_databases?: D1Entry[]; vars?: Record<string, unknown> };
}

export function readConfig(path: string): Wrangler {
  return Bun.JSONC.parse(readFileSync(join(root, path), "utf8")) as Wrangler;
}

export const webConfig = readConfig("apps/web/wrangler.jsonc");
export const pipelineConfig = readConfig("apps/pipeline/wrangler.jsonc");
export const previewDbConfig = readConfig("apps/pipeline/wrangler.preview-db.jsonc");

/** The database the preview workflow migrates and seeds. */
export const seededDb = (() => {
  const [db] = previewDbConfig.d1_databases ?? [];
  if (!db?.database_id || !db.migrations_dir) throw new Error("setup: no preview database entry");
  return db;
})();

/** Production databases: every top-level D1 entry of the two Workers' configs. */
export const productionDbs = [
  ...(webConfig.d1_databases ?? []),
  ...(pipelineConfig.d1_databases ?? []),
];

/** Every SQL text sent to a binding, and whether it reached the seeded database. */
export interface Sent {
  database: string;
  sql: string;
}

function d1Over(sqlite: SQLite, database: string, sent: Sent[]) {
  const statement = (sql: string) => {
    let params: unknown[] = [];
    const s = {
      bind(...p: unknown[]) {
        params = p;
        return s;
      },
      async all() {
        sent.push({ database, sql });
        return { results: sqlite.prepare(sql).all(...(params as [])), success: true, meta: {} };
      },
      async raw() {
        sent.push({ database, sql });
        return sqlite.prepare(sql).values(...(params as []));
      },
      async first(col?: string) {
        sent.push({ database, sql });
        const row = sqlite.prepare(sql).get(...(params as [])) as Record<string, unknown> | null;
        if (row === null) return null;
        return col === undefined ? row : row[col];
      },
      async run() {
        sent.push({ database, sql });
        const r = sqlite.prepare(sql).run(...(params as []));
        return { results: [], success: true, meta: { changes: r.changes } };
      },
    };
    return s;
  };
  return {
    prepare: statement,
    async batch(list: { run(): Promise<unknown> }[]) {
      const out = [];
      for (const s of list) out.push(await s.run());
      return out;
    },
    async exec(sql: string) {
      sent.push({ database, sql });
      sqlite.exec(sql);
      return { count: 1, duration: 0 };
    },
  };
}

/** A database that does not exist here: every call fails, and is recorded. */
function missingD1(database: string, sent: Sent[]) {
  const fail = (sql: string) => {
    sent.push({ database, sql });
    return Promise.reject(new Error(`database ${database} is not reachable offline`));
  };
  const statement = (sql: string) => {
    const s = {
      bind: () => s,
      all: () => fail(sql),
      raw: () => fail(sql),
      first: () => fail(sql),
      run: () => fail(sql),
    };
    return s;
  };
  return { prepare: statement, batch: () => fail("batch"), exec: (sql: string) => fail(sql) };
}

export interface Preview {
  /** The preview's web Worker, as a Preview runs it. */
  get(path: string): Promise<Response>;
  /** The seeded database, opened apart from the Worker's connection. */
  sqlite: SQLite;
  /** The D1 bindings of the web `previews` block. */
  d1: D1Entry[];
  /** What the Worker sent to its bindings. */
  sent: Sent[];
  /** Rows changed through the Worker's connection to the seeded database. */
  changesByWorker(): number;
  /** A hash of the seeded database's file. */
  fileHash(): string;
  /** The env the Worker was given. */
  env: Record<string, unknown>;
  close(): void;
}

let workerModule: Promise<{ default: { fetch(r: Request, env: unknown): Promise<Response> } }>;

function loadWorker() {
  workerModule ??= (async () => {
    // `cloudflare:workers` exists only in the Workers runtime: a stand-in
    // base class with its constructor shape, so the adapter's code runs.
    Bun.plugin({
      name: "cloudflare-workers-stand-in",
      setup(build) {
        build.module("cloudflare:workers", () => ({
          contents:
            "export class WorkerEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }",
          loader: "js",
        }));
      },
    });
    return import(join(root, "apps/web/src/cloudflare/worker.ts"));
  })();
  return workerModule;
}

export async function bootPreview(): Promise<Preview> {
  const dir = mkdtempSync(join(tmpdir(), "bd-preview-seed-"));
  try {
    const file = join(dir, "preview.sqlite");
    // 1. Fresh database and the migrations, as `d1 migrations apply`.
    const migrationsDir = resolve(root, "apps/pipeline", seededDb.migrations_dir as string);
    const setup = new SQLite(file, { create: true });
    for (const name of readdirSync(migrationsDir)
      .filter((n) => n.endsWith(".sql"))
      .sort()) {
      setup.exec(readFileSync(join(migrationsDir, name), "utf8"));
    }
    // 2. The seed, by the workflow's own command, then executed on it.
    const seedFile = join(dir, "seed.sql");
    const proc = Bun.spawnSync(["bun", "scripts/seed-preview.ts", seedFile], {
      cwd: root,
      stdout: "pipe",
      stderr: "pipe",
    });
    if (proc.exitCode !== 0) {
      throw new Error(`setup: seed-preview failed: ${proc.stderr.toString().slice(0, 400)}`);
    }
    setup.exec(readFileSync(seedFile, "utf8"));
    setup.close();

    // 3. The web Worker with the `previews` block's bindings only.
    const sent: Sent[] = [];
    const workerDb = new SQLite(file);
    const previews = webConfig.previews ?? {};
    const d1 = previews.d1_databases ?? [];
    const env: Record<string, unknown> = { ...(previews.vars ?? {}) };
    for (const entry of d1) {
      if (!entry.binding) continue;
      const name = entry.database_name ?? entry.database_id ?? "unknown";
      env[entry.binding] =
        entry.database_id === seededDb.database_id
          ? d1Over(workerDb, name, sent)
          : missingD1(name, sent);
    }
    const sqlite = new SQLite(file, { readonly: true });
    const { default: worker } = await loadWorker();
    return {
      get: (path) => worker.fetch(new Request(`${PREVIEW_ORIGIN}${path}`), env),
      sqlite,
      d1,
      sent,
      env,
      changesByWorker: () =>
        Number(
          (workerDb.query("SELECT total_changes() AS n").get() as { n: number } | null)?.n ?? 0,
        ),
      fileHash: () => createHash("sha256").update(readFileSync(file)).digest("hex"),
      close() {
        workerDb.close();
        sqlite.close();
        rmSync(dir, { recursive: true, force: true });
      },
    };
  } catch (err) {
    rmSync(dir, { recursive: true, force: true });
    throw err;
  }
}

/** Text a page shows, tags stripped and the common entities read back. */
export function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/\s+/g, " ");
}

/** `href` values of a page, entities read back. */
export function hrefs(html: string): string[] {
  return [...html.matchAll(/href="([^"]*)"/g)].map((m) => (m[1] ?? "").replace(/&amp;/g, "&"));
}
