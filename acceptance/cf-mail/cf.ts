// Helper (not a check), loaded by the checks of this folder under Bun.
//
// Runs both Workers as `wrangler deploy --dry-run` builds them (the commands
// of CI's `cloudflare` job), in the Workers runtime (miniflare, no account,
// no network), with the bindings their own wrangler.jsonc names: bd-pipeline
// with its D1 databases (the content one, and the private one: the entry
// whose `database_name` is `bd-private`), its R2 bucket and its service
// bindings; bd-web with its D1 database and every service binding it names
// to bd-pipeline's entrypoints. Outbound fetches answer 404, so a scan
// reaches no source. Each database starts empty and gets its migrations:
// the content database `packages/db/migrations`, the private one the
// `migrations_dir` its wrangler entry names (else
// `packages/private-db/migrations`).
//
// The `send_email` binding is the owner's (it needs the verified domain), so
// wrangler.jsonc does not name it. Here a stand-in takes its place: a third
// Worker, `bd-mail-sink`, whose entrypoint `Sink` has the binding's
// `send(message)` (the shape `apps/pipeline/src/core/mail/cloudflare.ts`
// types), records every message in its own D1 database and answers
// `{ messageId }`. bd-pipeline gets it as a service binding under every name
// the docs give a `send_email` binding (a `"send_email": [{ "name": … }]`
// snippet in a Markdown file under docs/, or in wrangler.jsonc), and, unless
// a check asks for the documented names only, under the common names in
// `EMAIL_NAMES` too.
//
// What the checks rely on, besides the code as it is:
// - Mail is on as an editor turns it on: the settings `mailDelivery`
//   "cloudflare" and `mailFromAddress` (and `mailSendTime` "00:00", so the
//   day's edition is due at any hour; `subscribeMinFillSeconds` 0) in the
//   content database's `settings` row.
// - The owner's alert address is the `ALERT_EMAIL` secret
//   (`apps/pipeline/src/core/mail/alert-mail.ts`), the links' signing key the
//   `SUBSCRIBE_SECRET` secret (local mode's key name, `MailDeps.secret`).
//   Both are given to bd-pipeline as plain-text bindings, as a Worker secret
//   is. No real secret: a random one per run.
// Never a real address: every address is under example.org.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { convertV4MiniflareOptions, Miniflare, Response as MiniflareResponse } from "miniflare";

export const ROOT = process.cwd();
export const OWNER = "owner-cf-mail@example.org";
export const FROM = "news-cf-mail@example.org";
export const CRON = "*/15 * * * *";
export const DAY = 86_400_000;

// --------------------------------------------------------------- failure
export class CheckFailure extends Error {}
export function fail(message: string): never {
  console.error(`FAIL: ${message}`);
  throw new CheckFailure(message);
}
export function report(err: unknown): void {
  if (!(err instanceof CheckFailure)) {
    console.error(`FAIL: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`);
  }
}
export function address(tag: string): string {
  return `reader-${tag}-${Math.random().toString(36).slice(2, 8)}@example.org`;
}

// ---------------------------------------------------------------- config
interface D1Entry {
  binding: string;
  database_name: string;
  database_id: string;
  migrations_dir?: string;
}
interface Service {
  binding: string;
  service: string;
  entrypoint?: string;
}
interface Bindings {
  d1_databases?: D1Entry[];
  r2_buckets?: { binding: string }[];
  services?: Service[];
  vars?: Record<string, string>;
  send_email?: { name: string }[];
}
export interface Config extends Bindings {
  name: string;
  compatibility_date: string;
  previews?: Bindings;
}
export const readConfig = (app: string): Config =>
  Bun.JSONC.parse(readFileSync(join(ROOT, "apps", app, "wrangler.jsonc"), "utf8")) as Config;

export const PRIVATE_NAME = "bd-private";
/** bd-pipeline's D1 entry for bd-private, or a failure naming what it binds. */
export function privateEntry(config: Config): D1Entry {
  const entry = config.d1_databases?.find((d) => d.database_name === PRIVATE_NAME);
  if (!entry)
    fail(
      `apps/pipeline/wrangler.jsonc binds no D1 database named ${PRIVATE_NAME}; it binds ${JSON.stringify(
        (config.d1_databases ?? []).map((d) => d.database_name),
      )}`,
    );
  return entry;
}

/** The common names a `send_email` binding goes by. */
export const EMAIL_NAMES = [
  "EMAIL",
  "SEND_EMAIL",
  "MAIL",
  "MAILER",
  "EMAIL_SENDER",
  "SENDER",
  "EMAIL_SENDING",
  "SEB",
];

function markdownUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(".md"))
    .map((e) => join(e.parentPath, e.name));
}

/** The `send_email` binding names given in docs/**.md and the Workers' wrangler.jsonc, by file. */
export function documentedEmailNames(): { file: string; names: string[] }[] {
  const files = [
    ...markdownUnder(join(ROOT, "docs")).filter((f) => !f.includes(`${join("docs", "adr")}`)),
    join(ROOT, "apps", "pipeline", "wrangler.jsonc"),
  ];
  const out: { file: string; names: string[] }[] = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    const names = new Set<string>();
    for (const block of text.matchAll(/["']?send_email["']?\s*[:=]\s*\[([^\]]*)\]/g)) {
      for (const n of (block[1] ?? "").matchAll(/["']?name["']?\s*[:=]\s*["']([A-Za-z0-9_]+)["']/g))
        names.add(n[1] as string);
    }
    for (const t of text.matchAll(/\[\[send_email\]\][^[]*?name\s*=\s*["']([A-Za-z0-9_]+)["']/g))
      names.add(t[1] as string);
    if (names.size > 0) out.push({ file: file.slice(ROOT.length + 1), names: [...names] });
  }
  return out;
}

// ----------------------------------------------------------------- build
let built: { pipeline: string; web: string; cleanup: () => void } | null = null;
/** Both Workers, built once per process by wrangler as CI builds them. */
export function build(): { pipeline: string; web: string } {
  if (built) return built;
  const out = mkdtempSync(join(tmpdir(), "bd-cf-mail-"));
  const client = join(ROOT, "apps", "web", "public", "client");
  const hadClient = existsSync(client);
  const cleanup = () => {
    rmSync(out, { recursive: true, force: true });
    if (!hadClient) rmSync(client, { recursive: true, force: true });
  };
  for (const app of ["pipeline", "web"]) {
    const r = Bun.spawnSync(
      ["bun", "x", "--bun", "wrangler", "deploy", "--dry-run", "--outdir", join(out, app)],
      { cwd: join(ROOT, "apps", app), stdout: "pipe", stderr: "pipe" },
    );
    if (r.exitCode !== 0) {
      const log = `${r.stdout.toString()}\n${r.stderr.toString()}`.trim().split("\n").slice(-20);
      cleanup();
      fail(`wrangler deploy --dry-run did not build ${app}:\n${log.join("\n")}`);
    }
  }
  built = { pipeline: join(out, "pipeline"), web: join(out, "web"), cleanup };
  return built;
}

// ---------------------------------------------------------------- run
function statements(sql: string): string[] {
  return sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}
async function migrate(db: D1Database, dir: string) {
  for (const f of readdirSync(dir)
    .filter((n) => n.endsWith(".sql"))
    .sort()) {
    for (const sql of statements(readFileSync(join(dir, f), "utf8"))) await db.prepare(sql).run();
  }
}

const SINK = `
import { WorkerEntrypoint } from "cloudflare:workers";
export class Sink extends WorkerEntrypoint {
  async send(message) {
    await this.env.SINK.prepare("CREATE TABLE IF NOT EXISTS sent (n INTEGER PRIMARY KEY AUTOINCREMENT, msg TEXT NOT NULL)").run();
    await this.env.SINK.prepare("INSERT INTO sent (msg) VALUES (?)").bind(JSON.stringify(message)).run();
    return { messageId: crypto.randomUUID() };
  }
}
export default { fetch() { return new Response("sink"); } };
`;

export interface SentMail {
  from: { email: string; name: string } | string;
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
}
export const toOf = (m: SentMail) =>
  (Array.isArray(m.to) ? m.to : [m.to]).map((t) => t.toLowerCase());

export interface Options {
  /** "deployed": the top-level bindings; "preview": the `previews` block. */
  as?: "deployed" | "preview";
  /** Bind the stand-in `send_email` binding: under every name (default), the documented ones only, or none. */
  email?: "all" | "documented" | "none";
  /** Settings merged into the content database's settings row before anything runs. */
  settings?: Record<string, unknown>;
}

export const MAIL_ON = {
  mailDelivery: "cloudflare",
  mailFromAddress: FROM,
  mailFromName: "CF Mail Check",
  mailSendTime: "00:00",
  subscribeMinFillSeconds: 0,
};

export interface Stack {
  mf: Miniflare;
  content: D1Database;
  /** The private database bd-pipeline binds; null in a preview. */
  private: D1Database | null;
  privateBinding: string | null;
  /** The names the stand-in binding is given to bd-pipeline under. */
  emailNames: string[];
  cron(): Promise<{ outcome: string; run: { slot: string; status: string } | null }>;
  /** Messages the stand-in binding has received. */
  sent(): Promise<SentMail[]>;
  /** Waits up to `ms` (real time) until `n` messages reached `to`. */
  waitFor(to: string, n?: number, ms?: number): Promise<SentMail[]>;
  web(path: string, init?: RequestInit): Promise<{ status: number; html: string }>;
  stop(): Promise<void>;
}

export async function start(options: Options = {}): Promise<Stack> {
  const as = options.as ?? "deployed";
  const pipeline = readConfig("pipeline");
  const web = readConfig("web");
  const bindings: Bindings = as === "deployed" ? pipeline : (pipeline.previews ?? {});
  const priv = as === "deployed" ? privateEntry(pipeline) : null;
  const dirs = build();

  const emailMode = options.email ?? "all";
  const documented = documentedEmailNames().flatMap((d) => d.names);
  const emailNames =
    emailMode === "none"
      ? []
      : [...new Set(emailMode === "documented" ? documented : [...documented, ...EMAIL_NAMES])];
  if (emailMode === "documented" && emailNames.length === 0)
    fail(
      'no `send_email` binding is documented: no Markdown file under docs/ (nor wrangler.jsonc) has a `"send_email": [{ "name": … }]` snippet',
    );

  const script = readdirSync(dirs.pipeline).find((f) => f.endsWith(".js"));
  const webScript = readdirSync(dirs.web).find((f) => f.endsWith(".js"));
  if (!script || !webScript) fail("wrangler wrote no Worker script");
  const TYPES = { wasm: "CompiledWasm", ttf: "Data", svg: "Text" } as const;
  const modules = [
    { type: "ESModule" as const, path: join(dirs.pipeline, script) },
    ...readdirSync(dirs.pipeline).flatMap((file) => {
      const type = TYPES[file.split(".").at(-1) as keyof typeof TYPES];
      return type === undefined ? [] : [{ type, path: join(dirs.pipeline, file) }];
    }),
  ];
  const d1Of = (b: Bindings) =>
    Object.fromEntries((b.d1_databases ?? []).map((d) => [d.binding, d.database_id]));
  const serviceOf = (b: Bindings) =>
    Object.fromEntries(
      (b.services ?? []).map((s) => [
        s.binding,
        { name: s.service, ...(s.entrypoint ? { entrypoint: s.entrypoint } : {}) },
      ]),
    );
  const sinkBinding = { name: "bd-mail-sink", entrypoint: "Sink" };
  const workers = [
    {
      name: pipeline.name,
      modules,
      modulesRoot: dirs.pipeline,
      compatibilityDate: pipeline.compatibility_date,
      d1Databases: d1Of(bindings),
      r2Buckets: (bindings.r2_buckets ?? []).map((r) => r.binding),
      bindings: {
        ...bindings.vars,
        PROBE_TOKEN: "cf-mail-check",
        ALERT_EMAIL: OWNER,
        SUBSCRIBE_SECRET: `check-${crypto.randomUUID()}`,
      },
      serviceBindings: {
        ...serviceOf(bindings),
        ...Object.fromEntries(emailNames.map((n) => [n, sinkBinding])),
      },
      outboundService: () => new MiniflareResponse("no network in this check", { status: 404 }),
    },
    {
      name: "bd-mail-sink",
      modules: true,
      script: SINK,
      compatibilityDate: pipeline.compatibility_date,
      d1Databases: { SINK: "sink" },
    },
  ];
  if (as === "deployed") {
    workers.push({
      name: web.name,
      modules: true,
      modulesRoot: dirs.web,
      scriptPath: join(dirs.web, webScript),
      compatibilityDate: web.compatibility_date,
      d1Databases: d1Of(web),
      serviceBindings: serviceOf(web),
      // biome-ignore lint/suspicious/noExplicitAny: miniflare's worker options, one shape per worker
    } as any);
  }
  // biome-ignore lint/suspicious/noExplicitAny: as above
  const mf = new Miniflare(convertV4MiniflareOptions({ workers } as any));
  try {
    const content = (await mf.getD1Database("DB", pipeline.name)) as unknown as D1Database;
    await migrate(content, join(ROOT, "packages", "db", "migrations"));
    let privateDb: D1Database | null = null;
    if (priv) {
      privateDb = (await mf.getD1Database(priv.binding, pipeline.name)) as unknown as D1Database;
      const dir = priv.migrations_dir
        ? join(ROOT, "apps", "pipeline", priv.migrations_dir)
        : join(ROOT, "packages", "private-db", "migrations");
      await migrate(privateDb, dir);
    }
    const settings = options.settings ?? {};
    const json = JSON.stringify(settings);
    const updated = await content
      .prepare("UPDATE settings SET json = json_patch(json, ?) WHERE id = 1")
      .bind(json)
      .run();
    if (updated.meta.changes === 0)
      await content
        .prepare("INSERT INTO settings (id, json, updated_at) VALUES (1, ?, 0)")
        .bind(json)
        .run();

    const sink = (await mf.getD1Database("SINK", "bd-mail-sink")) as unknown as D1Database;
    const sent = async (): Promise<SentMail[]> => {
      try {
        const rows = await sink.prepare("SELECT msg FROM sent ORDER BY n").all<{ msg: string }>();
        return rows.results.map((r) => JSON.parse(r.msg) as SentMail);
      } catch {
        return [];
      }
    };
    const worker = await mf.getWorker(pipeline.name);
    const stack: Stack = {
      mf,
      content,
      private: privateDb,
      privateBinding: priv?.binding ?? null,
      emailNames,
      async cron() {
        const r = await worker.scheduled({ cron: CRON });
        const run = await content
          .prepare("SELECT slot, status FROM runs ORDER BY started_at DESC LIMIT 1")
          .first<{ slot: string; status: string }>();
        return { outcome: r.outcome, run };
      },
      sent,
      async waitFor(to, n = 1, ms = 15_000) {
        const until = Date.now() + ms;
        for (;;) {
          const got = (await sent()).filter((m) => toOf(m).includes(to.toLowerCase()));
          if (got.length >= n || Date.now() > until) return got;
          await Bun.sleep(200);
        }
      },
      async web(path, init) {
        if (as !== "deployed") fail("a preview runs no bd-web here");
        const site = await mf.getWorker(web.name);
        const res = await site.fetch(`http://bd.test${path}`, {
          ...init,
          headers: { "accept-language": "en", ...(init?.headers as Record<string, string>) },
          redirect: "manual",
        } as never);
        return { status: res.status, html: await res.text() };
      },
      async stop() {
        await mf.dispose();
      },
    };
    return stack;
  } catch (err) {
    await mf.dispose();
    throw err;
  }
}

/** Removes the build. Call once at the end of a check. */
export function cleanup(): void {
  built?.cleanup();
  built = null;
}

/** Runs a check body; prints its PASS line and exits 0, or exits 1. */
export async function main(body: () => Promise<string>): Promise<never> {
  let code = 1;
  try {
    const line = await body();
    console.log(`PASS: ${line}`);
    code = 0;
  } catch (err) {
    report(err);
  } finally {
    cleanup();
  }
  process.exit(code);
}

// ----------------------------------------------------------------- pages
export interface Form {
  action: string;
  inputs: { name: string; type: string; value: string }[];
}
export async function forms(html: string): Promise<Form[]> {
  const out: Form[] = [];
  let current: Form | null = null;
  await new HTMLRewriter()
    .on("form", {
      element(el) {
        current = { action: el.getAttribute("action") ?? "", inputs: [] };
        out.push(current);
      },
    })
    .on("form input, form select, form textarea", {
      element(el) {
        const name = el.getAttribute("name");
        if (current === null || name === null) return;
        current.inputs.push({
          name,
          type: (el.getAttribute("type") ?? el.tagName).toLowerCase(),
          value: el.getAttribute("value") ?? "",
        });
      },
    })
    .transform(new Response(html))
    .text();
  return out;
}
export function subscribeForm(all: Form[]): Form | undefined {
  return all.find((f) => {
    try {
      return new URL(f.action, "http://x").pathname.endsWith("/subscribe");
    } catch {
      return false;
    }
  });
}
/** Whether a page shows the subscribe form's `sent` answer. */
export function isSent(html: string): boolean {
  return /class="SubscribeForm"[^>]*data-state="sent"|data-state="sent"[^>]*class="SubscribeForm"/.test(
    html,
  );
}
/** Posts the form's fields to bd-web as a browser with no script, from one client address. */
export async function postSubscribe(
  stack: Stack,
  form: Form | undefined,
  email: string,
): Promise<{ status: number; html: string }> {
  const fields: Record<string, string> = {};
  const action = form?.action ?? "/subscribe";
  for (const input of form?.inputs ?? []) {
    if (["submit", "button", "reset", "image", "checkbox", "radio"].includes(input.type)) continue;
    if (input.name === "email") fields.email = email;
    else if (input.type === "hidden") fields[input.name] = input.value;
    else fields[input.name] = "";
  }
  fields.email = email;
  if (!("since" in fields)) fields.since = String(Date.now() - 60_000);
  const path = new URL(action, "http://bd.test").pathname;
  return stack.web(path, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "cf-connecting-ip": "198.51.100.7",
    },
    body: new URLSearchParams(fields).toString(),
  });
}
/** Every link in a message, HTML `href`s and bare URLs in the text part. */
export function links(m: SentMail): URL[] {
  const raw = [
    ...[...(m.html ?? "").matchAll(/href="([^"]+)"/g)].map((x) =>
      (x[1] as string).replace(/&amp;/g, "&"),
    ),
    ...[...(m.text ?? "").matchAll(/https?:\/\/[^\s<>()"]+/g)].map((x) => x[0]),
  ];
  const out: URL[] = [];
  for (const r of raw) {
    try {
      out.push(new URL(r));
    } catch {}
  }
  return out;
}
export function isConfirmLink(u: URL): boolean {
  const p = u.pathname.replace(/^\/(en|zh|ja)(?=\/)/, "");
  if (p === "/confirm") return (u.searchParams.get("token") ?? "") !== "";
  const m = /^\/confirm\/([^/]+)$/.exec(p);
  return m !== null && m[1] !== "again";
}

/** A finished run long ago: the "no run for more than two intervals" alert holds at the next tick. */
export async function seedOldRun(stack: Stack): Promise<string> {
  const t = new Date(Date.now() - 30 * DAY);
  const p = (n: number) => String(n).padStart(2, "0");
  const slot = `${t.getUTCFullYear()}${p(t.getUTCMonth() + 1)}${p(t.getUTCDate())}T0000`;
  const at = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
  await stack.content
    .prepare("INSERT INTO runs (slot, status, started_at, finished_at) VALUES (?, 'done', ?, ?)")
    .bind(slot, at, at + 60_000)
    .run();
  return slot;
}

/**
 * A confirmed morning reader and an edition of an earlier day queued for
 * them and not sent yet: the mail step's drain sends it.
 */
export async function seedQueued(
  stack: Stack,
  email: string,
): Promise<{ sendId: string; subscriberId: string }> {
  const db = stack.private;
  if (!db) fail("no private database bound");
  const subscriberId = crypto.randomUUID();
  const sendId = crypto.randomUUID();
  const at = Date.now() - 2 * DAY;
  const day = new Date(at).toISOString().slice(0, 10);
  await db
    .prepare(
      `INSERT INTO subscribers (id, email, lang, edition, status, added_via, added_at, confirmed_at, token_key)
       VALUES (?, ?, 'en', 'morning', 'confirmed', 'form', ?, ?, ?)`,
    )
    .bind(subscriberId, email, at, at, crypto.randomUUID().replace(/-/g, ""))
    .run();
  await db
    .prepare(
      "INSERT INTO sends (id, kind, edition_key, status, created_at) VALUES (?, 'morning', ?, 'sending', ?)",
    )
    .bind(sendId, day, at)
    .run();
  await db
    .prepare(
      "INSERT INTO deliveries (send_id, subscriber_id, status, attempts, updated_at) VALUES (?, ?, 'queued', 0, ?)",
    )
    .bind(sendId, subscriberId, at)
    .run();
  return { sendId, subscriberId };
}
