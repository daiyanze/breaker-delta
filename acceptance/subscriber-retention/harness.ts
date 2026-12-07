// Helper (not a check), loaded by the local-mode checks of this folder under Bun.
//
// Runs local mode's pipeline in this process as `bun apps/local/start.ts`
// starts it (`startPipeline` of apps/pipeline/src/local: fixture sources,
// fake model, BD_SETUP=skip), in a fresh temporary data folder that is
// removed afterwards, with a clock this helper moves (`Date.now()` and
// `new Date()` read the check's time). No network, no secret.
//
// Subscribers are written straight into local mode's private database
// (`private.sqlite` in the data folder, the `subscribers` table of
// packages/private-db) with the times a check needs, then one run of the
// pipeline is started (`pipeline.tick()`) at a later hour, and the table is
// read back. Every address is a fresh one under example.org.
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const ROOT = process.cwd();

// ---------------------------------------------------------------- report
class CheckFailure extends Error {}
export function fail(message: string): never {
  console.error(`FAIL: ${message}`);
  throw new CheckFailure(message);
}
function report(err: unknown): void {
  if (!(err instanceof CheckFailure))
    console.error(`FAIL: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`);
}

// ----------------------------------------------------------------- clock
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
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
/** A whole UTC hour some days from now, plus 20 minutes: the start of local mode. */
export function startTime(): number {
  return Math.floor(RealDate.now() / HOUR) * HOUR + 3 * DAY + 20 * MINUTE;
}

let counter = 0;
/** A fresh address under example.org, lower case. */
export function address(tag: string): string {
  counter += 1;
  return `reader-${tag}-${counter}-${Math.random().toString(36).slice(2, 8)}@example.org`;
}

// -------------------------------------------------------------- settings
const { SettingsSchema } = await import(`${ROOT}/packages/contracts/src/index.ts`);
type Field = { safeParse(v: unknown): { success: boolean } };
export const settingsShape = SettingsSchema.shape as Record<string, Field>;
export const settingsDefaults = SettingsSchema.parse({}) as Record<string, unknown>;

/**
 * The two periods' settings: the one whose default is 48 and whose name says
 * hours and unconfirmed (pending, unconfirmed, confirm), and the one whose
 * default is 30 and whose name says days and unsubscribed. Fails when there
 * is not exactly one of each.
 */
export function periodKeys(): { unconfirmedHours: string; unsubscribedDays: string } {
  const keys = Object.keys(settingsShape);
  const hours = keys.filter(
    (k) => settingsDefaults[k] === 48 && /hour/i.test(k) && /(pending|unconfirm|confirm)/i.test(k),
  );
  const days = keys.filter((k) => settingsDefaults[k] === 30 && /day/i.test(k) && /unsub/i.test(k));
  if (hours.length !== 1)
    fail(
      `settings have ${hours.length} keys for the unconfirmed period (default 48, named for hours and ` +
        `pending/unconfirmed): ${hours.join(", ") || "none"}`,
    );
  if (days.length !== 1)
    fail(
      `settings have ${days.length} keys for the unsubscribed period (default 30, named for days and ` +
        `unsubscribed): ${days.join(", ") || "none"}`,
    );
  return { unconfirmedHours: hours[0] as string, unsubscribedDays: days[0] as string };
}

// ------------------------------------------------------------ local mode
export interface Sub {
  email: string;
  status: "pending" | "confirmed" | "unsubscribed";
  addedAt: number;
  confirmedAt?: number | null;
  unsubscribedAt?: number | null;
  addedVia?: "form" | "desk";
  stoppedAt?: number | null;
  bounces?: number;
}

export interface Local {
  dataDir: string;
  // biome-ignore lint/suspicious/noExplicitAny: the local adapter's object, typed by the code under test
  lp: any;
  logs: string[];
  add(rows: Sub[]): void;
  has(email: string): boolean;
  /** Moves the clock to `ms` and runs the pipeline once; fails unless the run is done. */
  run(ms: number): Promise<{ slot: string }>;
  /** Changes settings as an editor does at the desk. */
  setSettings(patch: Record<string, unknown>): Promise<void>;
  /** The run's step records (`run_steps` of the content database). */
  steps(
    slot: string,
  ): { step: string; status: string; output: string | null; error: string | null }[];
  stop(): Promise<void>;
}

export async function startLocal(start: number, vars: Record<string, string> = {}): Promise<Local> {
  setNow(start);
  const dataDir = mkdtempSync(join(tmpdir(), "bd-retention-"));
  for (const k of Object.keys(process.env)) if (/^(SMTP_|MAIL_FROM)/.test(k)) delete process.env[k];
  delete process.env.BD_BRIDGE_COMMAND;
  delete process.env.READ_SOURCE;
  delete process.env.FIXTURE_SET;
  const logs: string[] = [];
  const { startPipeline } = await import(`${ROOT}/apps/pipeline/src/local/index.ts`);
  const lp = startPipeline({
    dataDir,
    port: 0,
    tickSeconds: 86400,
    vars: { BD_SETUP: "skip", MODEL_DRIVER: "fake", ...vars },
    sources: "fixtures",
    log: (line: string) => logs.push(line),
  });
  await lp.idle();
  const open = (file: string, readonly: boolean) =>
    new Database(join(dataDir, file), readonly ? { readonly: true } : { readwrite: true });
  const local: Local = {
    dataDir,
    lp,
    logs,
    add(rows) {
      const db = open("private.sqlite", false);
      try {
        const q = db.query(
          `INSERT INTO subscribers (id, email, lang, edition, status, added_via, added_by, added_at,
             confirmed_at, unsubscribed_at, bounces_in_a_row, stopped_at, token_key)
           VALUES (?, ?, 'en', 'morning', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        );
        for (const r of rows) {
          const via = r.addedVia ?? "form";
          q.run(
            crypto.randomUUID(),
            r.email,
            r.status,
            via,
            via === "desk" ? "editor-check" : null,
            r.addedAt,
            r.confirmedAt ?? null,
            r.unsubscribedAt ?? null,
            r.bounces ?? 0,
            r.stoppedAt ?? null,
            crypto.randomUUID(),
          );
        }
      } finally {
        db.close();
      }
    },
    has(email) {
      const db = open("private.sqlite", true);
      try {
        return db.query("SELECT 1 FROM subscribers WHERE email = ?").get(email) !== null;
      } finally {
        db.close();
      }
    },
    async run(ms) {
      setNow(ms);
      await lp.idle();
      const r = await lp.pipeline.tick();
      if (!r.started || r.status !== "done")
        fail(
          `the pipeline's run at ${new RealDate(ms).toISOString()} did not finish: ${JSON.stringify(r)}`,
        );
      return { slot: r.slot };
    },
    async setSettings(patch) {
      const view = await lp.desk.settings();
      const changed = await lp.desk.changeSettings(
        { id: "check", method: "local" },
        patch,
        view.version,
      );
      if (changed.kind !== "saved")
        fail(`the desk did not save ${JSON.stringify(patch)}: ${JSON.stringify(changed)}`);
    },
    steps(slot) {
      const db = open("content.db", true);
      try {
        return db
          .query(
            "SELECT step, status, output, error FROM run_steps WHERE slot = ? ORDER BY finished_at",
          )
          .all(slot) as ReturnType<Local["steps"]>;
      } finally {
        db.close();
      }
    },
    async stop() {
      await lp.stop().catch(() => {});
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
  return local;
}

/** Runs a check body with local mode, always stopping it and removing its data. */
export async function withLocal(
  body: (local: Local, start: number) => Promise<string>,
  vars: Record<string, string> = {},
) {
  let local: Local | null = null;
  try {
    const start = startTime();
    local = await startLocal(start, vars);
    const line = await body(local, start);
    await local.stop();
    console.log(`PASS: ${line}`);
    process.exit(0);
  } catch (err) {
    if (local) await local.stop().catch(() => {});
    report(err);
    process.exit(1);
  }
}

/** Fails naming every address whose presence is not as expected. */
export function expectRows(local: Local, gone: [string, string][], kept: [string, string][]) {
  const wrong: string[] = [];
  for (const [email, what] of gone) if (local.has(email)) wrong.push(`still there: ${what}`);
  for (const [email, what] of kept) if (!local.has(email)) wrong.push(`deleted: ${what}`);
  if (wrong.length > 0) fail(wrong.join("; "));
}
