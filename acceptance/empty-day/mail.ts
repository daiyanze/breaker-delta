// Helper (not a check), loaded by the checks of this folder under Bun.
//
// A copy of acceptance/mail-delivery/mail.ts, with one change: the sources
// answer through `feed` (below), which a check switches between "empty" (a
// day with no content) and "fixtures" (a day with content).
//
// Runs the pipeline's local adapter in this process, as `bun apps/local/start.ts`
// does (`startPipeline` of apps/pipeline/src/local, fake model,
// BD_SETUP=skip: no network, no secret), on a fresh temporary data folder,
// with a clock this helper moves: `Date.now()` and `new Date()` read the
// check's time, so a check can tick the step runner at 08:30 Tokyo on several
// days. A fake SMTP server listens on 127.0.0.1 and records every
// conversation: who was offered (RCPT TO), what it answered, and every
// message it accepted. It refuses or accepts each recipient by the check's
// rule, which is how a check makes an address bounce (a permanent `550`
// refusal) or fail for now (a temporary `451`).
//
// What the checks rely on, besides the code as it is (the private database
// `private.sqlite` with its `subscribers`, `sends` and `deliveries` tables,
// `packages/private-db/src/schema.ts`; the settings row; the desk's
// `changeSettings`):
// - The delivery method is a setting (`SettingsSchema` in
//   packages/contracts/src/model.ts) whose default is "off" and which takes
//   the value "smtp". The checks find it by that, not by its name, and set
//   it the way the desk does (`desk.changeSettings`).
// - The SMTP server, user and password are read through the pipeline's
//   secret reader (the environment, then local mode's `keys.env`), under
//   `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` and `SMTP_PASSWORD` (also offered
//   as one `SMTP_URL`, smtp://user:password@host:port). The sender address
//   is offered as `MAIL_FROM`. When the settings schema has keys for the
//   SMTP host, port or user, or for the sender's address or name, the checks
//   set them too; the password is never put in settings.
// - Plain SMTP on that port, no TLS (the fake server offers no STARTTLS),
//   AUTH PLAIN or LOGIN offered.
// - One message per subscriber per edition (each carries its own
//   unsubscribe link), so a recipient named in an accepted message got it.
// - A permanent refusal of a recipient (`550` at RCPT TO) is a bounce; a
//   temporary one (`451`) is a failure the send queue retries.
// - The daily edition goes out at the first run at or after `mailSendTime`
//   in `timeZone` (defaults 08:00, Asia/Tokyo); the weekly one on Monday at
//   that time.
// Never a real address: every address is under example.org.
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type FakeSmtp, fail, fakeSmtp, type Rule, report } from "./smtp.ts";

export * from "./smtp.ts";

export const ROOT = process.cwd();

// ---------------------------------------------------------------- clock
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

export function setNow(ms: number): void {
  fakeNow = ms;
}
export function now(): number {
  return fakeNow;
}

/** Epoch ms of a wall-clock time in Asia/Tokyo (UTC+9, no daylight saving). */
export function tokyo(y: number, m: number, d: number, hh: number, mm = 0): number {
  return RealDate.UTC(y, m - 1, d, hh - 9, mm);
}

export const DAY = 86_400_000;

/**
 * A Monday in Tokyo some weeks after today, as [y, m, d]: the checks' "day 0".
 * In the future, so no data the run writes is older than the run.
 */
export function aMonday(): [number, number, number] {
  const t = new RealDate(RealDate.now() + 21 * DAY);
  // Tokyo's calendar day of t.
  const tk = new RealDate(t.getTime() + 9 * 3_600_000);
  const back = (tk.getUTCDay() + 6) % 7; // days since Monday
  const monday = new RealDate(
    RealDate.UTC(tk.getUTCFullYear(), tk.getUTCMonth(), tk.getUTCDate() - back),
  );
  return [monday.getUTCFullYear(), monday.getUTCMonth() + 1, monday.getUTCDate()];
}

/** Tokyo wall-clock time `days` after day [y, m, d] at hh:mm. */
export function dayAt(day: [number, number, number], days: number, hh: number, mm = 0): number {
  return tokyo(day[0], day[1], day[2], hh, mm) + days * DAY;
}

// ------------------------------------------------------------------ feed
// What the sources answer. "empty": every URL is a 404, so a run fetches
// nothing and no wave can form (a day with no content). "fixtures": each
// fetch group's recorded fixture, as `sources: "fixtures"` gives, so waves
// form (a day with content). Nothing goes to the network in either.
const { fixtureFetch } = await import(`${ROOT}/apps/pipeline/src/core/fixture-sources.ts`);
const { readFixture } = await import(`${ROOT}/apps/pipeline/src/local/server.ts`);
export const feed: { mode: "empty" | "fixtures" } = { mode: "empty" };
let feedInstalled = false;
function installFeed(): void {
  if (feedInstalled) return;
  feedInstalled = true;
  const fixtures = fixtureFetch(readFixture, () => fakeNow) as typeof fetch;
  const stub = (async (input: string | URL | Request, init?: RequestInit) =>
    feed.mode === "fixtures"
      ? fixtures(input, init)
      : new Response("nothing today", { status: 404 })) as typeof fetch;
  globalThis.fetch = stub;
}

// -------------------------------------------------------------- pipeline
const { SettingsSchema } = await import(`${ROOT}/packages/contracts/src/index.ts`);
type Shape = Record<string, { safeParse(v: unknown): { success: boolean } }>;
const shape = SettingsSchema.shape as Shape;
const defaults = SettingsSchema.parse({}) as Record<string, unknown>;

/** The delivery-method setting: default "off", takes "smtp". Null when there is none. */
export function methodKey(): string | null {
  return (
    Object.keys(defaults).find(
      (k) => defaults[k] === "off" && shape[k]?.safeParse("smtp").success === true,
    ) ?? null
  );
}
export { defaults, SettingsSchema };

const accepts = (key: string, value: unknown) => shape[key]?.safeParse(value).success === true;

export const SMTP_USER = "bd-check";

/** SMTP's secrets in the environment, where the secret reader looks first. */
export function smtpEnv(port: number, password: string): void {
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = String(port);
  process.env.SMTP_USER = SMTP_USER;
  process.env.SMTP_PASSWORD = password;
  process.env.SMTP_URL = `smtp://${SMTP_USER}:${encodeURIComponent(password)}@127.0.0.1:${port}`;
  process.env.MAIL_FROM = "desk@example.org";
}

export interface Pipe {
  dataDir: string;
  smtp: FakeSmtp;
  /** The SMTP password the checks gave, in the environment only. */
  password: string;
  // biome-ignore lint/suspicious/noExplicitAny: the local adapter's object, typed by the code under test
  lp: any;
  /** Sets settings keys as the desk does; fails the check when refused. */
  change(patch: Record<string, unknown>): Promise<void>;
  /** Sets the delivery method to SMTP, pointed at a fake server (default: `smtp`). */
  useSmtp(server?: FakeSmtp): Promise<void>;
  /** Adds a confirmed subscriber straight to the private database; returns its id. */
  addSubscriber(email: string, edition?: "morning" | "weekly", lang?: string): string;
  /** Moves the clock to `ms`, labels the SMTP window, runs that slot. */
  tick(ms: number, label: string): Promise<{ status?: string; reason?: string; started: boolean }>;
  /** Runs a query on the private database. */
  priv<T>(sql: string, ...params: (string | number | null)[]): T[];
  content<T>(sql: string, ...params: (string | number | null)[]): T[];
  /** Stops the pipeline (keeps the data folder). */
  close(): Promise<void>;
  /** Starts the pipeline again on the same data folder. */
  reopen(): Promise<void>;
  /** Stops everything and removes the data folder. */
  stop(): Promise<void>;
  log: string[];
}

/**
 * Starts the local pipeline at `start` (a time before the send time, so its
 * first run sends nothing), with SMTP's secrets in the environment and the
 * delivery method still at its default.
 */
export async function startPipe(start: number, rule?: Rule): Promise<Pipe> {
  installFeed();
  setNow(start);
  const smtp = await fakeSmtp(rule);
  const dataDir = mkdtempSync(join(tmpdir(), "bd-mail-"));
  const password = `pw-${crypto.randomUUID()}`;
  smtpEnv(smtp.port, password);
  delete process.env.BD_BRIDGE_COMMAND;
  const { startPipeline } = await import(`${ROOT}/apps/pipeline/src/local/index.ts`);
  const log: string[] = [];
  const open = async () => {
    const lp = startPipeline({
      dataDir,
      port: 0,
      tickSeconds: 86400,
      vars: { BD_SETUP: "skip", MODEL_DRIVER: "fake" },
      // No `sources`: scan fetches through `globalThis.fetch`, which is the
      // check's `feed` below (never the network).
      log: (line: string) => log.push(line),
    });
    await lp.idle();
    return lp;
  };
  const pipe: Pipe = {
    dataDir,
    smtp,
    password,
    lp: await open(),
    log,
    async change(patch) {
      const view = await pipe.lp.desk.settings();
      const result = await pipe.lp.desk.changeSettings(
        { id: "check", method: "local" },
        patch,
        view.version,
      );
      if (result.kind !== "saved" && result.kind !== "unchanged")
        fail(`the desk refused the settings ${JSON.stringify(patch)}: ${JSON.stringify(result)}`);
    },
    async useSmtp(server = smtp) {
      smtpEnv(server.port, password);
      const key = methodKey();
      if (key === null)
        fail(
          'there is no delivery-method setting (a setting whose default is "off" and takes "smtp")',
        );
      const patch: Record<string, unknown> = { [key]: "smtp" };
      for (const k of Object.keys(shape)) {
        if (/pass|secret/i.test(k)) continue;
        if (/smtp/i.test(k) && /host|server/i.test(k)) patch[k] = "127.0.0.1";
        else if (/smtp/i.test(k) && /port/i.test(k))
          patch[k] = accepts(k, server.port) ? server.port : String(server.port);
        else if (/smtp/i.test(k) && /user/i.test(k)) patch[k] = SMTP_USER;
        else if (/from/i.test(k) && /addr|email|mail/i.test(k) && accepts(k, "desk@example.org"))
          patch[k] = "desk@example.org";
        else if (/from/i.test(k) && /name/i.test(k) && accepts(k, "Breaker Delta"))
          patch[k] = "Breaker Delta";
      }
      for (const k of Object.keys(patch)) if (!accepts(k, patch[k])) delete patch[k];
      await pipe.change(patch);
    },
    addSubscriber(email, edition = "morning", lang = "en") {
      const id = crypto.randomUUID();
      const db = new Database(join(dataDir, "private.sqlite"));
      try {
        db.query(
          `INSERT INTO subscribers (id, email, lang, edition, status, added_via, added_by, added_at, confirmed_at, token_key)
           VALUES (?, ?, ?, ?, 'confirmed', 'desk', 'check', ?, ?, ?)`,
        ).run(id, email, lang, edition, now() - DAY, now() - DAY, crypto.randomUUID());
      } finally {
        db.close();
      }
      return id;
    },
    async tick(ms, label) {
      setNow(ms);
      smtp.window = label;
      await pipe.lp.idle();
      const result = await pipe.lp.pipeline.tick();
      return result;
    },
    priv(sql, ...params) {
      const db = new Database(join(dataDir, "private.sqlite"), { readonly: true });
      try {
        return db.query(sql).all(...params) as never;
      } finally {
        db.close();
      }
    },
    content(sql, ...params) {
      const db = new Database(join(dataDir, "content.db"), { readonly: true });
      try {
        return db.query(sql).all(...params) as never;
      } finally {
        db.close();
      }
    },
    async close() {
      await pipe.lp.stop();
    },
    async reopen() {
      pipe.lp = await open();
    },
    async stop() {
      await pipe.lp.stop().catch(() => {});
      await smtp.stop().catch(() => {});
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
  return pipe;
}

/** Runs a check body with a pipeline, always stopping it and removing its data. */
export async function withPipe(
  start: number,
  rule: Rule | undefined,
  body: (pipe: Pipe) => Promise<string>,
): Promise<void> {
  let pipe: Pipe | null = null;
  try {
    pipe = await startPipe(start, rule);
    const line = await body(pipe);
    await pipe.stop();
    console.log(line);
    process.exit(0);
  } catch (err) {
    if (pipe) await pipe.stop().catch(() => {});
    report(err);
    process.exit(1);
  }
}
