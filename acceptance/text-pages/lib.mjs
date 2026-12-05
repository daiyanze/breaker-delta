// Helper for the text-pages checks: the local site (spawned with Bun, see
// site.ts) and headless Chromium (playwright-core from apps/web). Every
// check runs from the repository root and leaves no file behind, except
// pictures saved into $ONUS_PICTURES.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
process.chdir(ROOT);

const require = createRequire(join(ROOT, "apps/web/package.json"));
const { chromium } = require("playwright-core");

export const LANGS = ["en", "zh", "ja"];
export const PAGES = ["/privacy", "/terms"];
export const WIDTHS = { desktop: 1440, phone: 390 };

/** The path of `path` in `lang`: English has no prefix in the fixture set. */
export function inLang(path, lang) {
  return lang === "en" ? path : `/${lang}${path}`;
}

export function fail(message) {
  console.log(`FAIL: ${message}`);
  process.exit(1);
}

/** Starts the site and a browser; returns helpers and a `close`. */
export async function start() {
  const child = spawn("bun", [join(ROOT, "acceptance/text-pages/site.ts")], {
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
  /** Opens `path` at `width` px in `scheme`; returns { page, status, context }. */
  const open = async (path, { width = 1440, height = 900, scheme = "light" } = {}) => {
    const context = await browser.newContext({
      viewport: { width, height },
      colorScheme: scheme,
      locale: "en-US",
    });
    const page = await context.newPage();
    const response = await page.goto(url + path, { waitUntil: "networkidle" });
    return { page, context, status: response?.status() ?? 0 };
  };
  return { url, browser, open, close };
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

/** Where pictures go: $ONUS_PICTURES, or null when it is not set. */
export function picturesDir() {
  const dir = process.env.ONUS_PICTURES;
  if (!dir) return null;
  mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * In the page: the text page's sections. Each `h2` inside `main` is a small
 * heading; its body is the paragraphs and list items in the nearest
 * ancestor that holds more than the heading. Returns rects and sizes.
 */
export async function sections(page) {
  return page.evaluate(() => {
    const out = [];
    for (const h of document.querySelectorAll("main h2")) {
      let box = h.parentElement;
      while (box && box.tagName !== "MAIN") {
        const texts = [...box.querySelectorAll("p, li")].filter(
          (el) => !el.contains(h) && !h.contains(el),
        );
        if (texts.length > 0) break;
        box = box.parentElement;
      }
      if (!box || box.tagName === "MAIN") {
        out.push({
          heading: h.textContent.trim(),
          head: h.getBoundingClientRect().toJSON(),
          body: [],
        });
        continue;
      }
      const body = [...box.querySelectorAll("p, li")]
        .filter((el) => !el.contains(h) && !h.contains(el) && el.textContent.trim() !== "")
        .map((el) => {
          const r = el.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(el);
          const lines = [...range.getClientRects()].map((x) => x.width);
          return {
            text: el.textContent.trim().slice(0, 60),
            rect: r.toJSON(),
            fontSize: parseFloat(getComputedStyle(el).fontSize),
            widest: Math.max(0, ...lines),
            visible: r.width > 0 && r.height > 0,
          };
        })
        .filter((b) => b.visible);
      out.push({
        heading: h.textContent.trim(),
        head: h.getBoundingClientRect().toJSON(),
        headSize: parseFloat(getComputedStyle(h).fontSize),
        body,
      });
    }
    return out;
  });
}
