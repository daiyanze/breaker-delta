// Helper (not a check), loaded by the checks of this folder under Bun.
//
// Runs the pipeline's local adapter in this process, as `bun apps/local/start.ts`
// does (`startPipeline` of apps/pipeline/src/local, fixture sources, fake model,
// BD_SETUP=skip: no network, no secret), on a fresh temporary data folder,
// with a clock this helper moves: `Date.now()` and `new Date()` read the
// check's time. A fake SMTP server (`smtp.ts`) listens on 127.0.0.1 and
// records every message it accepts and who it went to. Built on the same
// ground as acceptance/mail-delivery (PR #429).
//
// An alert reaches the owner when the fake SMTP server accepts a message
// addressed to the owner's address. What the checks rely on, besides the
// code as it is:
// - Mail is on the way the mail sender (#157) turns it on: the delivery
//   method setting (default "off", takes "smtp") set to "smtp" through the
//   desk's `changeSettings`, SMTP's host, port, user and password read through
//   the secret reader as `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
//   `SMTP_PASSWORD` (also `SMTP_URL`), plain SMTP with AUTH, no TLS.
// - The owner's address is one address, `owner-…@example.org`, given in
//   every place a writer could reasonably read it from, so the checks do not
//   choose the name: the sender address setting (`mailFromAddress`, and
//   `MAIL_FROM` in the environment); every settings key whose name speaks of
//   the owner, alerts, an admin or notifications and that takes an email
//   address (or a list of them); and the environment variables in
//   `OWNER_ENV` below, which the secret reader also reads. If the writer
//   reads the owner's address from somewhere else, the checks cannot see it.
// - No subscriber is on the list, so no edition mail goes anywhere: every
//   message to the owner's address is an alert.
// Never a real address: every address is under example.org.
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type FakeSmtp, fail, fakeSmtp, report } from "./smtp.ts";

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

export function now(): number {
  return fakeNow;
}

export const HOUR = 3_600_000;
export const DAY = 86_400_000;

/** 01:00 UTC of a day some weeks after today: the checks' start, in the future. */
export function start(): number {
  const t = new RealDate(RealDate.now() + 21 * DAY);
  return RealDate.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), 1, 30);
}

// -------------------------------------------------------------- settings
const { SettingsSchema } = await import(`${ROOT}/packages/contracts/src/index.ts`);
type Shape = Record<string, { safeParse(v: unknown): { success: boolean } }>;
const shape = SettingsSchema.shape as Shape;
const defaults = SettingsSchema.parse({}) as Record<string, unknown>;
const accepts = (key: string, value: unknown) => shape[key]?.safeParse(value).success === true;

/** Where the owner's address may be read from the environment (and the secret reader). */
export const OWNER_ENV = [
  "OWNER_EMAIL",
  "OWNER_MAIL",
  "OWNER_ADDRESS",
  "BD_OWNER_EMAIL",
  "ALERT_EMAIL",
  "ALERTS_EMAIL",
  "ALERT_TO",
  "ALERTS_TO",
  "ALERT_MAIL_TO",
  "ALERTS_MAIL_TO",
  "MAIL_TO_OWNER",
  "MAIL_OWNER",
  "MAIL_FROM",
];

const SMTP_USER = "bd-check";

// -------------------------------------------------------------- pipeline
export interface Pipe {
  dataDir: string;
  smtp: FakeSmtp;
  owner: string;
  // biome-ignore lint/suspicious/noExplicitAny: the local adapter's object, typed by the code under test
  lp: any;
  /** Sets settings keys as the desk does; fails the check when refused. */
  change(patch: Record<string, unknown>): Promise<void>;
  /** Moves the clock to `ms`, labels the SMTP window, runs that slot. */
  tick(ms: number, label: string): Promise<{ status?: string; reason?: string; started: boolean }>;
  /** Messages the owner's address got (in one window, or all). */
  ownerMail(window?: string): { to: string[]; data: string; window: string }[];
  /** Runs statements on the content database, as another process would. */
  write(sql: string, ...params: (string | number | null)[]): void;
  /** Stops the pipeline (keeps the data folder): no tick runs. */
  close(): Promise<void>;
  /** Starts the pipeline again on the same data folder at `ms` (it ticks once on start). */
  reopen(ms: number, label: string): Promise<void>;
  stop(): Promise<void>;
  log: string[];
}

/**
 * Starts the local pipeline at `at` (its first tick runs then), turns mail on
 * over SMTP to the fake server and gives the owner's address.
 */
export async function startPipe(at: number): Promise<Pipe> {
  fakeNow = at;
  const smtp = await fakeSmtp();
  smtp.window = "start";
  const dataDir = mkdtempSync(join(tmpdir(), "bd-alert-mail-"));
  const owner = `owner-${Math.random().toString(36).slice(2, 10)}@example.org`;
  const password = `pw-${crypto.randomUUID()}`;
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = String(smtp.port);
  process.env.SMTP_USER = SMTP_USER;
  process.env.SMTP_PASSWORD = password;
  process.env.SMTP_URL = `smtp://${SMTP_USER}:${encodeURIComponent(password)}@127.0.0.1:${smtp.port}`;
  for (const name of OWNER_ENV) process.env[name] = owner;
  delete process.env.BD_BRIDGE_COMMAND;
  const { startPipeline } = await import(`${ROOT}/apps/pipeline/src/local/index.ts`);
  const log: string[] = [];
  const open = async () => {
    const lp = startPipeline({
      dataDir,
      port: 0,
      tickSeconds: 86400,
      vars: { BD_SETUP: "skip", MODEL_DRIVER: "fake" },
      sources: "fixtures",
      log: (line: string) => log.push(line),
    });
    await lp.idle();
    return lp;
  };
  const pipe: Pipe = {
    dataDir,
    smtp,
    owner,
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
    async tick(ms, label) {
      fakeNow = ms;
      smtp.window = label;
      await pipe.lp.idle();
      return await pipe.lp.pipeline.tick();
    },
    ownerMail(window) {
      return smtp.messages.filter(
        (m) => m.to.includes(owner) && (window === undefined || m.window === window),
      );
    },
    write(sql, ...params) {
      const db = new Database(join(dataDir, "content.db"));
      try {
        db.exec("PRAGMA busy_timeout = 5000");
        db.query(sql).run(...params);
      } finally {
        db.close();
      }
    },
    async close() {
      await pipe.lp.stop();
    },
    async reopen(ms, label) {
      fakeNow = ms;
      smtp.window = label;
      pipe.lp = await open();
    },
    async stop() {
      await pipe.lp.stop().catch(() => {});
      await smtp.stop().catch(() => {});
      rmSync(dataDir, { recursive: true, force: true });
    },
  };

  // Mail on, as the mail sender's checks turn it on, and the owner's address.
  const method = Object.keys(defaults).find((k) => defaults[k] === "off" && accepts(k, "smtp"));
  if (!method) fail('setup: there is no delivery-method setting (default "off", takes "smtp")');
  const patch: Record<string, unknown> = { [method]: "smtp" };
  for (const k of Object.keys(shape)) {
    if (/pass|secret/i.test(k)) continue;
    if (/smtp/i.test(k) && /host|server/i.test(k)) patch[k] = "127.0.0.1";
    else if (/smtp/i.test(k) && /port/i.test(k))
      patch[k] = accepts(k, smtp.port) ? smtp.port : String(smtp.port);
    else if (/smtp/i.test(k) && /user/i.test(k)) patch[k] = SMTP_USER;
    else if (/from/i.test(k) && /addr|email|mail/i.test(k) && accepts(k, owner)) patch[k] = owner;
    else if (/owner|alert|admin|notif/i.test(k)) {
      if (accepts(k, owner)) patch[k] = owner;
      else if (accepts(k, [owner])) patch[k] = [owner];
    }
  }
  for (const k of Object.keys(patch)) if (!accepts(k, patch[k])) delete patch[k];
  try {
    await pipe.change(patch);
  } catch (err) {
    await pipe.stop();
    throw err;
  }
  return pipe;
}

/** Runs a check body with a pipeline, always stopping it and removing its data. */
export async function withPipe(at: number, body: (pipe: Pipe) => Promise<string>): Promise<void> {
  let pipe: Pipe | null = null;
  try {
    pipe = await startPipe(at);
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

/** A message's text as a reader sees it: headers and body, quoted-printable and base64 parts decoded. */
export function readable(data: string): string {
  const qp = data
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(Number.parseInt(h, 16)));
  const b64 = (data.match(/(?:^[A-Za-z0-9+/=]{16,}$\n?)+/gm) ?? [])
    .map((block) => Buffer.from(block.replace(/\s+/g, ""), "base64").toString("utf8"))
    .join("\n");
  const words = data.replace(/=\?utf-8\?b\?([^?]+)\?=/gi, (_, s) =>
    Buffer.from(s, "base64").toString("utf8"),
  );
  return [data, qp, b64, words].join("\n");
}
