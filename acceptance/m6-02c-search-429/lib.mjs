// Helper for the checks (not a check). Starts the real local site over
// fixture data (serve.ts, run with Bun) and, on request, headless Chromium.
// Leaves no file behind, except pictures saved into $ONUS_PICTURES.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
process.chdir(ROOT);

export function fail(message) {
  console.log(`FAIL: ${message}`);
  process.exit(1);
}

/** Starts the site; returns its URL and `stop`. */
export async function startSite() {
  const child = spawn("bun", [join(ROOT, "acceptance/m6-02c-search-429/serve.ts")], {
    cwd: ROOT,
    stdio: ["pipe", "pipe", "inherit"],
  });
  const url = await new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error("site did not start in 60 s")), 60_000);
    child.on("exit", (code) => no(new Error(`site exited with ${code}`)));
    child.on("error", (error) => no(error));
    createInterface({ input: child.stdout }).once("line", (line) => {
      clearTimeout(timer);
      ok(JSON.parse(line).url);
    });
  });
  const stop = () =>
    new Promise((done) => {
      child.removeAllListeners("exit");
      child.on("exit", done);
      child.stdin.end();
      setTimeout(() => child.kill("SIGKILL"), 5_000).unref();
    });
  return { url, stop };
}

/** Headless Chromium from the workspace's playwright-core. */
export async function launchBrowser() {
  const require = createRequire(join(ROOT, "apps/web/package.json"));
  const { chromium } = require("playwright-core");
  return chromium.launch();
}

/**
 * Sends `path` from one client (`cf-connecting-ip`) until an answer is 429,
 * at most `max` times. Returns that answer ({ status, headers, body }) or null.
 */
export async function floodUntil429(base, path, headers, max = 400) {
  for (let i = 0; i < max; i += 1) {
    const res = await fetch(base + path, { headers });
    const body = await res.text();
    if (res.status === 429) return { status: res.status, headers: res.headers, body, sent: i + 1 };
  }
  return null;
}

/** A positive whole number of seconds, as `Retry-After` gives a delay. */
export const isDelay = (value) => value !== null && /^\d+$/.test(value) && Number(value) > 0;

/** Where pictures go: $ONUS_PICTURES, or null when it is not set. */
export function picturesDir() {
  const dir = process.env.ONUS_PICTURES;
  if (!dir) return null;
  mkdirSync(dir, { recursive: true });
  return dir;
}
