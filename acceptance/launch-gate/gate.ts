/**
 * Helper for the launch-gate checks (not a check itself).
 *
 * - `simulated()` runs the real simulated 14-day run (`bun scripts/simulate.ts
 *   --data-dir <temp>`, #391, the owner's stand-in for the first two gate
 *   conditions) in a temporary folder and reads counts back from the content
 *   database it wrote. The folder is removed by `cleanup()`.
 * - `serve(dir)` starts the real local site (`startSite`, the adapter
 *   `bun run local` uses) on 127.0.0.1 over that database.
 * - `record()` reads the gate record, `docs/launch/gate.md`, and
 *   `entry(...)` finds the entry for one condition in it.
 *
 * The record's form these checks expect: one entry per gate condition, a
 * table row, a list item or a paragraph (a heading's section counts as one
 * entry), that names the condition and gives its result as "met" (or
 * "pass"), with the counts it was checked by. No network; nothing is left
 * behind except pictures in $ONUS_PICTURES.
 */
import { Database } from "bun:sqlite";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const ROOT = join(import.meta.dir, "../..");
export const RECORD = "docs/launch/gate.md";
const WEB = join(ROOT, "apps/web");

class CheckFailed extends Error {}
export function fail(message: string): never {
  throw new CheckFailed(message);
}

/** Runs `body`; prints its line and exits 0, or one FAIL line and exits 1. */
export async function check(body: () => Promise<string>) {
  let code = 0;
  try {
    console.log(await body());
  } catch (err) {
    console.log(`FAIL: ${err instanceof Error ? err.message : String(err)}`);
    code = 1;
  } finally {
    for (const f of cleanups.splice(0)) await f();
  }
  process.exit(code);
}

const cleanups: (() => Promise<void> | void)[] = [];

export interface Simulated {
  dir: string;
  intervalMinutes: number;
  /** Runs, oldest first. */
  runs: { slot: string; status: string }[];
  /** Verdicts a person confirmed. */
  confirmed: number;
}

/** Runs `scripts/simulate.ts` in a temporary folder and reads counts back. */
export function simulated(): Simulated {
  const dir = mkdtempSync(join(tmpdir(), "bd-gate-check-"));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  const r = Bun.spawnSync(["bun", "scripts/simulate.ts", "--data-dir", dir], {
    cwd: ROOT,
    stdout: "pipe",
    stderr: "pipe",
  });
  if (r.exitCode !== 0) {
    fail(`scripts/simulate.ts exited ${r.exitCode}: ${r.stderr.toString().trim().slice(-300)}`);
  }
  const db = new Database(join(dir, "content.db"), { readonly: true });
  try {
    const settings = db.query("SELECT json FROM settings WHERE id = 1").get() as {
      json: string;
    } | null;
    const intervalMinutes = settings ? Number(JSON.parse(settings.json).runIntervalMinutes) : 60;
    const runs = db.query("SELECT slot, status FROM runs ORDER BY slot").all() as {
      slot: string;
      status: string;
    }[];
    const { n } = db
      .query("SELECT COUNT(*) AS n FROM verdicts WHERE status = 'confirmed' AND editor IS NOT NULL")
      .get() as { n: number };
    return { dir, intervalMinutes, runs, confirmed: n };
  } finally {
    db.close();
  }
}

/** A slot id such as 20261117T1100, as UTC milliseconds. */
export function slotMs(slot: string): number {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})$/.exec(slot);
  if (!m) fail(`unreadable slot id ${slot}`);
  const [, y, mo, d, h, mi] = m.map(Number) as number[];
  return Date.UTC(y as number, (mo as number) - 1, d, h, mi);
}

/**
 * The longest stretch of slots in a row, one scheduled slot after another
 * with no slot missing and every run finished (`done`), in days.
 */
export function longestOnSchedule(sim: Simulated): { days: number; runs: number } {
  const step = sim.intervalMinutes * 60_000;
  let best = 0;
  let current = 0;
  let previous: number | null = null;
  for (const run of sim.runs) {
    const at = slotMs(run.slot);
    if (run.status !== "done") {
      current = 0;
      previous = null;
      continue;
    }
    current = previous !== null && at - previous === step ? current + 1 : 1;
    previous = at;
    best = Math.max(best, current);
  }
  // n runs in a row cover (n - 1) intervals from the first slot to the last.
  const days = best === 0 ? 0 : ((best - 1) * step) / (24 * 60 * 60_000);
  return { days, runs: best };
}

export interface Site {
  url: string;
}

/** The real local site over a content database folder, stopped by `check`. */
export async function serve(dataDir: string): Promise<Site> {
  const { startSite } = await import(join(WEB, "src/local/server.ts"));
  const site = startSite({ port: 0, hostname: "127.0.0.1", vars: {}, dataDir, log: () => {} });
  cleanups.push(() => site.stop());
  return { url: site.url };
}

/** Saves a full-page picture of each path in $ONUS_PICTURES, when it is set. */
export async function pictures(site: Site, shots: { path: string; name: string }[]) {
  const dir = process.env.ONUS_PICTURES;
  if (!dir) return;
  const { chromium } = await import(Bun.resolveSync("playwright-core", WEB));
  const browser = await chromium.launch({ headless: true });
  try {
    for (const { path, name } of shots) {
      for (const [width, label] of [
        [1440, "desktop"],
        [390, "phone"],
      ] as const) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        await page.goto(site.url + path, { waitUntil: "load" });
        await page.screenshot({ path: join(dir, `${name}.${label}.png`), fullPage: true });
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}

/** The gate record's text. */
export function record(): string {
  const file = join(ROOT, RECORD);
  if (!existsSync(file)) fail(`no gate record at ${RECORD}`);
  return readFileSync(file, "utf8");
}

/**
 * The record's entries: each table row, each list item, each paragraph; a
 * heading and the text under it up to the next heading also count as one,
 * named by its heading line alone (`head`).
 */
function entries(text: string): { head: string; body: string }[] {
  const out: { head: string; body: string }[] = [];
  const push = (body: string, head = body) => out.push({ head, body });
  const lines = text.split(/\r?\n/);
  let para: string[] = [];
  let section: string[] | null = null;
  const flush = () => {
    if (para.length) push(para.join(" "));
    para = [];
  };
  for (const line of lines) {
    if (/^#{1,6}\s/.test(line)) {
      flush();
      if (section) push(section.join(" "), section[0]);
      section = [line];
      continue;
    }
    section?.push(line);
    if (/^\s*\|/.test(line)) {
      flush();
      push(line);
    } else if (/^\s*([-*+]|\d+\.)\s/.test(line)) {
      flush();
      para = [line];
    } else if (line.trim() === "") {
      flush();
    } else {
      para.push(line);
    }
  }
  flush();
  if (section) push(section.join(" "), section[0]);
  return out;
}

/**
 * The record's entries that name a condition (every pattern matches) and
 * give it as met. Fails when none does.
 */
export function entry(condition: string, names: RegExp[]): string[] {
  const text = record();
  const named = entries(text)
    .filter((e) => names.every((n) => n.test(e.head)))
    .map((e) => e.body);
  if (named.length === 0) fail(`${RECORD} has no entry for "${condition}"`);
  const met = named.filter(
    (e) => /\b(met|pass(ed)?)\b/i.test(e) && !/\bnot\s+(met|passed)\b|\bunmet\b/i.test(e),
  );
  if (met.length === 0) fail(`${RECORD} does not record "${condition}" as met`);
  return met;
}

/** Fails unless one of `found` matches every pattern. */
export function requireIn(found: string[], what: string, patterns: RegExp[]) {
  if (!found.some((e) => patterns.every((p) => p.test(e)))) {
    fail(`${RECORD}'s entry for ${what}`);
  }
}
