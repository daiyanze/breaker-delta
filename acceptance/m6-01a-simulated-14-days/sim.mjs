// Helper (not a check) for the m6-01a checks.
//
// The entry point the work must provide (named in COVERAGE.md):
//
//   bun scripts/simulate.ts [--data-dir <dir>] [--stop-after <step> --stop-slot <n>]
//
// It drives the pipeline's tick() on a fake clock through at least 14 days
// of slots at the default run interval, with fixture sources and the fake
// model, against a fresh local-mode content database (`<dir>/content.db`,
// the file `bun run local` makes). A 14-day review falls due only after
// day 14, so the run goes on until it has come due, been proposed and been
// confirmed through the desk action. It exits 0 once every slot finished. The
// simulated days end before the real time the script starts, so the site
// (which reads on the real clock) shows them. With `--stop-after <step>
// --stop-slot <n>` it stops right after that step of the n-th slot (0 is the
// first) is recorded, leaving that run unfinished as a killed process
// would; the same command again on the same folder, without the stop flags,
// resumes that run from `run_steps` and finishes the rest. Without
// `--data-dir` it works in a temporary folder and removes it.
//
// Checks run under Bun (bun:sqlite, the site's local adapter). Run by Node,
// this module runs the same check again under Bun and exits with its code.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

if (!globalThis.Bun) {
  const r = spawnSync("bun", process.argv.slice(1), { stdio: "inherit" });
  process.exit(r.status ?? 1);
}

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
process.chdir(ROOT);

export const ENTRY = "scripts/simulate.ts";
export const DAYS = 14;
export const DAY_MS = 24 * 60 * 60 * 1000;

export function fail(message) {
  console.log(`FAIL: ${message}`);
  process.exit(1);
}

/** A failure found while the check runs; thrown so that cleanup still happens. */
export class CheckFailure extends Error {}

/** The failure message for an error caught by a check. */
export const describeError = (err) =>
  err instanceof CheckFailure
    ? err.message
    : `setup: ${err instanceof Error ? err.message : String(err)}`;

export function pass(message) {
  console.log(`PASS: ${message}`);
  process.exit(0);
}

/** A fresh temporary folder; `done()` removes it. */
export function tempDir(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  return { dir, done: () => rmSync(dir, { recursive: true, force: true }) };
}

/** The environment of a simulation: no local-mode or desk variables from the caller's shell. */
export function cleanEnv(extra = {}) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith("BD_") || key.startsWith("DESK_")) delete env[key];
  }
  for (const key of ["PROBE_TOKEN", "REPORT_TOKEN", "READ_SOURCE", "FIXTURE_SET", "MODEL_DRIVER"]) {
    delete env[key];
  }
  return { ...env, ...extra };
}

/**
 * Runs the entry point with `args`; resolves with its exit code, its output
 * and how long it took. Fails the check at once when the entry point does
 * not exist.
 */
export function simulate(args, { env = cleanEnv(), timeoutMs = 600_000 } = {}) {
  if (!existsSync(join(ROOT, ENTRY))) {
    throw new CheckFailure(`the simulation's entry point ${ENTRY} does not exist`);
  }
  return new Promise((done) => {
    const started = performance.now();
    const child = spawn("bun", [ENTRY, ...args], {
      cwd: ROOT,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    const read = (chunk) => {
      output += chunk;
      if (output.length > 200_000) output = output.slice(-100_000);
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.on("exit", (code, signal) => {
      clearTimeout(timer);
      done({ code, signal, output, ms: performance.now() - started });
    });
  });
}

/** The last lines of a simulation's output, for a failure message. */
export const tail = (output, lines = 8) => output.trim().split("\n").slice(-lines).join("\n");

export async function openDb(file, { readonly = true } = {}) {
  if (!existsSync(file)) {
    throw new CheckFailure(`the simulation left no content database at ${file}`);
  }
  const { Database } = await import("bun:sqlite");
  return new Database(file, readonly ? { readonly: true } : { readwrite: true });
}

/** The run interval the simulation ran at: the settings row, else the default. */
export async function runInterval(db) {
  const { SettingsSchema } = await import(join(ROOT, "packages/contracts/src/model.ts"));
  let stored = {};
  try {
    const row = db.query("SELECT json FROM settings ORDER BY id DESC LIMIT 1").get();
    if (row) stored = JSON.parse(row.json);
  } catch {
    // No settings row: the defaults.
  }
  return SettingsSchema.parse(stored).runIntervalMinutes;
}

/** A slot id ("20261119T0500", UTC) as epoch milliseconds. */
export function slotMs(slot) {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})$/.exec(slot);
  if (!m) return Number.NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
}

/** The run's step names, in order, from the pipeline. */
export async function stepNames() {
  const { STEP_NAMES } = await import(join(ROOT, "apps/pipeline/src/core/steps.ts"));
  return [...STEP_NAMES];
}

/** The real site's local adapter over a data folder (read-only, real clock). */
export async function startSiteOn(dataDir) {
  const { startSite } = await import(join(ROOT, "apps/web/src/local/server.ts"));
  return startSite({ port: 0, vars: {}, dataDir, log: () => {} });
}

let reads = 0;
/** A page of the site in English; a query string keeps it out of the page cache. */
export async function page(site, path) {
  reads += 1;
  const url = new URL(path, site);
  url.searchParams.set("acceptance", `m6-01a-${reads}`);
  const res = await fetch(url, { headers: { "accept-language": "en" } });
  return { status: res.status, html: await res.text(), url: url.href };
}

const decode = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Number.parseInt(n, 16)))
    .replace(/&amp;/g, "&");

/** The text a reader sees in a piece of HTML. */
export const textOf = (html) =>
  decode(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

/** The track record's row for a topic: the smallest list item with a stamp linking to its page. */
export function rowFor(html, slug) {
  const link = new RegExp(`href="[^"]*/topic/${slug}"`);
  const fits = (li) => link.test(li) && /class="(?:[^"]*\s)?Stamp[\s"]/.test(li);
  let best = null;
  for (const start of [...html.matchAll(/<li\b/gi)].map((m) => m.index)) {
    let depth = 0;
    const re = /<li\b|<\/li>/gi;
    re.lastIndex = start;
    for (let m = re.exec(html); m; m = re.exec(html)) {
      depth += m[0].toLowerCase() === "</li>" ? -1 : 1;
      if (depth === 0) {
        const li = html.slice(start, m.index + 5);
        if (fits(li) && (best === null || li.length < best.length)) best = li;
        break;
      }
    }
  }
  return best;
}

/** The text of each stamp in a piece of HTML (an element whose class names a Stamp). */
export function stampsIn(html) {
  const out = [];
  const re = /<(\w+)\b[^>]*\bclass="(?:[^"]*\s)?Stamp(?:\s[^"]*)?"[^>]*>/gi;
  for (const m of html.matchAll(re)) {
    const rest = html.slice(m.index + m[0].length);
    const close = new RegExp(`</${m[1]}>`, "i").exec(rest);
    out.push(textOf(close ? rest.slice(0, close.index) : rest));
  }
  return out;
}

/** The site's English strings (the words the site already shows, not this work's). */
export async function english() {
  const { en } = await import(join(ROOT, "apps/web/src/core/strings/en.ts"));
  return en;
}
