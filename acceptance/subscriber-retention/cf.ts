// Helper (not a check), loaded by the Cloudflare checks of this folder under Bun.
//
// Runs bd-pipeline's Cloudflare adapter (apps/pipeline/src/cloudflare/
// worker.ts) as the cron trigger runs it: its default export's `scheduled`
// handler, with an `env` of bindings, and the run it hands to
// `ctx.waitUntil` awaited. Nothing of Cloudflare is installed or reached:
// - `cloudflare:workers` (only the Workers runtime has it) is a stand-in
//   module with the `WorkerEntrypoint` base class, as worker.test.ts does;
// - `DB` and `PRIVATE_DB` are D1 stand-ins over bun:sqlite files in a fresh
//   temporary folder (prepare/bind/all/raw/first/run/batch, a batch in one
//   transaction), migrated with the repository's migrations as
//   `wrangler d1 migrations apply` would (the content database's and
//   packages/private-db's);
// - `BLOBS` is an R2 stand-in in memory;
// - the global `fetch` the scan step uses answers from local mode's recorded
//   source fixtures (`fixtureFetch`), so nothing goes to the network;
// - `MODEL_DRIVER` is "fake"; `SUBSCRIBE_SECRET` and `SITE_ORIGIN` are set as
//   on the production Worker. A check may leave `PRIVATE_DB` unbound, as on a
//   preview.
// The clock is the check's: `Date.now()` reads it.
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const ROOT = process.cwd();

class CheckFailure extends Error {}
export function fail(message: string): never {
  console.error(`FAIL: ${message}`);
  throw new CheckFailure(message);
}

const RealDate = Date;
let fakeNow = RealDate.now();
class CheckDate extends RealDate {
  constructor(...args: unknown[]) {
    if (args.length === 0) super(fakeNow);
    else super(...(args as [string | number]));
  }
  static override now(): number {
    return fakeNow;
  }
}
globalThis.Date = CheckDate as DateConstructor;
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

Bun.plugin({
  name: "cloudflare-workers-stand-in",
  setup(build) {
    build.module("cloudflare:workers", () => ({
      loader: "object",
      exports: {
        WorkerEntrypoint: class {
          constructor(
            readonly ctx: unknown,
            readonly env: unknown,
          ) {}
        },
      },
    }));
  },
});

let counter = 0;
export function address(tag: string): string {
  counter += 1;
  return `reader-${tag}-${counter}-${Math.random().toString(36).slice(2, 8)}@example.org`;
}

// ------------------------------------------------------------ stand-ins
type Param = string | number | bigint | boolean | null | Uint8Array;
function d1(sqlite: Database) {
  const statement = (sql: string, params: Param[] = []) => {
    const q = () => sqlite.query(sql);
    const s = {
      sql,
      params,
      bind: (...p: Param[]) => statement(sql, p),
      async all() {
        return { results: q().all(...(params as never[])), success: true, meta: {} };
      },
      async raw() {
        return q().values(...(params as never[]));
      },
      async first(column?: string) {
        const row = (q().get(...(params as never[])) as Record<string, unknown> | null) ?? null;
        if (row === null) return null;
        return column === undefined ? row : (row[column] ?? null);
      },
      async run() {
        const r = q().run(...(params as never[]));
        return {
          success: true,
          meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) },
        };
      },
      runNow() {
        return q().run(...(params as never[]));
      },
    };
    return s;
  };
  return {
    prepare: (sql: string) => statement(sql),
    async batch(statements: ReturnType<typeof statement>[]) {
      const results: unknown[] = [];
      sqlite.transaction(() => {
        for (const s of statements) {
          const returns = /\breturning\b/i.test(s.sql) || /^\s*select/i.test(s.sql);
          if (returns) results.push({ results: sqlite.query(s.sql).all(...(s.params as never[])) });
          else results.push({ meta: { changes: s.runNow().changes } });
        }
      })();
      return results;
    },
    async exec(sql: string) {
      sqlite.exec(sql);
      return { count: 1 };
    },
  };
}

function r2() {
  const objects = new Map<string, Uint8Array>();
  const toBytes = async (body: unknown): Promise<Uint8Array> => {
    if (body instanceof Uint8Array) return body;
    if (typeof body === "string") return new TextEncoder().encode(body);
    if (body instanceof ArrayBuffer) return new Uint8Array(body);
    return new Uint8Array(await new Response(body as BodyInit).arrayBuffer());
  };
  return {
    async get(key: string) {
      const b = objects.get(key);
      if (b === undefined) return null;
      return {
        key,
        arrayBuffer: async () => b.slice().buffer,
        text: async () => new TextDecoder().decode(b),
        body: new Response(b).body,
      };
    },
    async put(key: string, body: unknown) {
      objects.set(key, await toBytes(body));
      return { key };
    },
    async delete(key: string | string[]) {
      for (const k of Array.isArray(key) ? key : [key]) objects.delete(k);
    },
    async list(options: { prefix?: string } = {}) {
      const keys = [...objects.keys()].filter((k) => k.startsWith(options.prefix ?? "")).sort();
      return { objects: keys.map((key) => ({ key })), truncated: false };
    },
    async head(key: string) {
      return objects.has(key) ? { key } : null;
    },
  };
}

// ---------------------------------------------------------------- worker
export interface Sub {
  email: string;
  status: "pending" | "confirmed" | "unsubscribed";
  addedAt: number;
  confirmedAt?: number | null;
  unsubscribedAt?: number | null;
}

export interface Cf {
  /** Writes rows into the PRIVATE_DB stand-in; fails when it is not bound. */
  add(rows: Sub[]): void;
  has(email: string): boolean;
  /** The cron trigger at `ms`: runs `scheduled` and awaits the run. */
  cron(ms: number): Promise<{ slot: string; status?: string; started: boolean }>;
  steps(
    slot: string,
  ): { step: string; status: string; output: string | null; error: string | null }[];
}

export async function withWorker(
  opts: { privateDb: boolean; quiet?: boolean },
  body: (cf: Cf, start: number) => Promise<string>,
) {
  const dir = mkdtempSync(join(tmpdir(), "bd-retention-cf-"));
  const open: Database[] = [];
  try {
    const start = Math.floor(RealDate.now() / HOUR) * HOUR + 3 * DAY + 20 * 60_000;
    fakeNow = start;
    const { migrate } = await import(`${ROOT}/apps/pipeline/src/local/migrate.ts`);
    const { MIGRATIONS, PRIVATE_MIGRATIONS } = await import(
      `${ROOT}/apps/pipeline/src/local/migrations.ts`
    );
    const content = new Database(join(dir, "content.db"), { create: true });
    open.push(content);
    migrate(content, MIGRATIONS);
    let priv: Database | null = null;
    if (opts.privateDb) {
      priv = new Database(join(dir, "private.db"), { create: true });
      open.push(priv);
      migrate(priv, PRIVATE_MIGRATIONS);
    }
    const { fixtureFetch } = await import(`${ROOT}/apps/pipeline/src/core/fixture-sources.ts`);
    const { readFixture } = await import(`${ROOT}/apps/pipeline/src/local/server.ts`);
    globalThis.fetch = fixtureFetch(readFixture, () => Date.now()) as typeof fetch;
    const worker = (await import(`${ROOT}/apps/pipeline/src/cloudflare/worker.ts`)).default;
    const env: Record<string, unknown> = {
      DB: d1(content),
      BLOBS: r2(),
      MODEL_DRIVER: "fake",
      SUBSCRIBE_SECRET: `secret-${crypto.randomUUID()}`,
      SITE_ORIGIN: "https://site.example.org",
      ...(priv ? { PRIVATE_DB: d1(priv) } : {}),
    };
    const cf: Cf = {
      add(rows) {
        if (priv === null) fail("the check wrote subscribers with no PRIVATE_DB bound");
        const q = priv.query(
          `INSERT INTO subscribers (id, email, lang, edition, status, added_via, added_at,
             confirmed_at, unsubscribed_at, token_key)
           VALUES (?, ?, 'en', 'morning', ?, 'form', ?, ?, ?, ?)`,
        );
        for (const r of rows)
          q.run(
            crypto.randomUUID(),
            r.email,
            r.status,
            r.addedAt,
            r.confirmedAt ?? null,
            r.unsubscribedAt ?? null,
            crypto.randomUUID(),
          );
      },
      has(email) {
        if (priv === null) return false;
        return priv.query("SELECT 1 FROM subscribers WHERE email = ?").get(email) !== null;
      },
      async cron(ms) {
        fakeNow = ms;
        const pending: Promise<unknown>[] = [];
        const ctx = {
          waitUntil: (p: Promise<unknown>) => pending.push(p),
          passThroughOnException() {},
        };
        await worker.scheduled({ cron: "0 * * * *", scheduledTime: ms, noRetry() {} }, env, ctx);
        const results = await Promise.all(pending);
        const tick = results.find(
          (r): r is { slot: string; started: boolean; status?: string } =>
            typeof r === "object" && r !== null && "slot" in r,
        );
        if (!tick) fail("the scheduled handler handed no run to ctx.waitUntil");
        return tick;
      },
      steps(slot) {
        return content
          .query("SELECT step, status, output, error FROM run_steps WHERE slot = ?")
          .all(slot) as ReturnType<Cf["steps"]>;
      },
    };
    const line = await body(cf, start);
    if (!opts.quiet) console.log(`PASS: ${line}`);
    return 0;
  } catch (err) {
    if (!(err instanceof CheckFailure))
      console.error(`FAIL: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`);
    return 1;
  } finally {
    for (const db of open) db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
