// Helper for the cjk-fonts checks (not a check): the local site over the
// `busy` fixtures (spawned with Bun, see site.ts) and headless Chromium
// (playwright-core from apps/web, the browser `bun run ui:browser`
// installs). No network. Every check runs from the repository root and
// leaves no file behind, except pictures saved into $ONUS_PICTURES.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
process.chdir(ROOT);

const require = createRequire(join(ROOT, "apps/web/package.json"));
const { chromium } = require("playwright-core");

/** Han, hiragana or katakana. */
export const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

export function fail(message) {
  console.log(`FAIL: ${message}`);
  process.exit(1);
}

/** Starts the site and a browser; returns helpers and a `close`. */
async function start() {
  const child = spawn("bun", [join(ROOT, "acceptance/cjk-fonts/site.ts")], {
    cwd: ROOT,
    stdio: ["pipe", "pipe", "inherit"],
  });
  const url = await new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error("site did not start in 30 s")), 30_000);
    child.on("exit", (code) => no(new Error(`site exited with ${code}`)));
    child.on("error", (error) => no(error));
    createInterface({ input: child.stdout }).once("line", (line) => {
      clearTimeout(timer);
      ok(JSON.parse(line).url);
    });
  });
  let browser;
  try {
    browser = await chromium.launch();
  } catch (error) {
    child.kill("SIGTERM");
    throw error;
  }
  const close = async () => {
    await browser.close().catch(() => {});
    child.stdin.end();
    child.kill("SIGTERM");
  };
  /** A fresh context (an empty cache) at `width` px. */
  const context = (width = 375) =>
    browser.newContext({ viewport: { width, height: 800 }, locale: "en-US" });
  return { url, browser, context, close };
}

/** Runs `body` with the site and browser up, and always cleans up. */
export async function run(body) {
  let env;
  try {
    env = await start();
  } catch (error) {
    console.log(`SETUP ERROR: ${error.message}`);
    process.exit(2);
  }
  let message;
  try {
    message = await body(env);
  } catch (error) {
    await env.close();
    fail(error.message);
  }
  await env.close();
  console.log(message);
  process.exit(0);
}

/**
 * The path of a topic page in `lang`: the first link to a topic on that
 * language's front page (opened in its own context, so the caller's cache
 * stays empty).
 */
export async function topicPath(env, lang) {
  const ctx = await env.context();
  const page = await ctx.newPage();
  await page.goto(`${env.url}/${lang}/`, { waitUntil: "load" });
  const href = await page.$$eval(
    "a[href]",
    (as, prefix) =>
      as.map((a) => new URL(a.href).pathname).find((p) => p.startsWith(prefix)) ?? null,
    `/${lang}/topic/`,
  );
  await ctx.close();
  if (href === null) throw new Error(`/${lang}/ links to no topic page`);
  return href;
}

/**
 * Opens `path` in `ctx` and weighs what it fetches until the network is
 * idle, the way #376 measured: HTML, CSS, script and JSON at their gzip size
 * when the server does not compress them, fonts and images as sent. Returns
 * { page, status, total, files: [{ url, path, bytes }] }.
 */
export async function weigh(env, ctx, path) {
  const page = await ctx.newPage();
  const sizes = [];
  page.on("requestfinished", (req) => {
    sizes.push(
      (async () => {
        const res = await req.response();
        if (res === null) return { url: req.url(), bytes: 0 };
        const text = ["document", "stylesheet", "script", "fetch", "xhr"].includes(
          req.resourceType(),
        );
        const encoded = res.headers()["content-encoding"];
        const body = await res.body().catch(() => Buffer.alloc(0));
        return { url: req.url(), bytes: text && !encoded ? gzipSync(body).length : body.length };
      })(),
    );
  });
  const response = await page.goto(env.url + path, { waitUntil: "networkidle" });
  const files = (await Promise.all(sizes)).map((f) => ({ ...f, path: new URL(f.url).pathname }));
  const total = files.reduce((a, f) => a + f.bytes, 0);
  return { page, status: response?.status() ?? 0, total, files };
}

export const kib = (bytes) => Math.round(bytes / 1024);

/** Where pictures go: $ONUS_PICTURES, or null when it is not set. */
export function picturesDir() {
  const dir = process.env.ONUS_PICTURES;
  if (!dir) return null;
  mkdirSync(dir, { recursive: true });
  return dir;
}
