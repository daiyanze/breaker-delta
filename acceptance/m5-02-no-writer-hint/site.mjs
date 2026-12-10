// Helper for the checks (not a check): runs world.ts with Bun and hands back
// each installation's site URL and stored facts, plus readers for a page's
// visible text. Every check runs from the repository root, needs no network
// and leaves no file behind, except pictures saved into $ONUS_PICTURES.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(here, "../..");

export function startWorld() {
  return new Promise((done, reject) => {
    const child = spawn("bun", [join(here, "world.ts")], {
      cwd: ROOT,
      env: { ...process.env, MODEL_DRIVER: "" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`world did not start in 120 s: ${err.slice(-2000)}`));
    }, 120_000);
    child.stderr.on("data", (d) => {
      err += d;
    });
    child.stdout.on("data", (d) => {
      out += d;
      const nl = out.indexOf("\n");
      if (nl === -1) return;
      clearTimeout(timer);
      done({
        installs: JSON.parse(out.slice(0, nl)),
        stop: () =>
          new Promise((ok) => {
            child.on("exit", ok);
            child.stdin.end();
            setTimeout(() => child.kill(), 10_000).unref();
          }),
      });
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`world exited with ${code} before starting: ${err.slice(-2000)}`));
    });
  });
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? Number.parseInt(e.slice(2), 16) : Number(e.slice(1));
      return String.fromCodePoint(n);
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/**
 * The text a reader of the page's body gets, one line per text node, plus
 * the text-bearing attributes (alt, aria-label, title) in the body. The
 * head, scripts and styles are left out. Entities decoded, spaces folded.
 */
export function bodyLines(html) {
  const start = html.search(/<body\b/i);
  const body = start === -1 ? html : html.slice(start);
  const parts = [];
  for (const m of body.matchAll(/\s(?:alt|aria-label|title)\s*=\s*"([^"]*)"/gi)) parts.push(m[1]);
  const text = body
    .replace(/<script\b[\s\S]*?<\/script>/gi, "\n")
    .replace(/<style\b[\s\S]*?<\/style>/gi, "\n")
    .replace(/<[^>]+>/g, "\n");
  parts.push(...text.split("\n"));
  return parts.map((l) => decode(l).replace(/\s+/g, " ").trim()).filter((l) => l.length > 0);
}

/** The hrefs of the page's links, entities decoded. */
export function links(html) {
  return [...html.matchAll(/<a\b[^>]*\shref\s*=\s*"([^"]*)"/gi)].map((m) => decode(m[1]));
}

/** The path of a page in a language; the first site language has no prefix. */
export const inLang = (path, lang, languages) =>
  lang === languages[0] ? path : `/${lang}${path === "/" ? "" : path}`;

export async function get(base, path) {
  const res = await fetch(base + path);
  return { status: res.status, html: await res.text() };
}

/**
 * The lines `page` has that `other` lacks, leaving out any line that changes
 * between two reads of `other` (`otherAgain`), such as a clock.
 */
export function extra(page, other, otherAgain) {
  const a = new Set(bodyLines(other));
  const b = new Set(bodyLines(otherAgain));
  const volatile = new Set([...a].filter((l) => !b.has(l)));
  for (const l of b) if (!a.has(l)) volatile.add(l);
  const page2 = bodyLines(page);
  return [...new Set(page2.filter((l) => !a.has(l) && !b.has(l) && !volatile.has(l)))];
}

/** Where pictures go: $ONUS_PICTURES, or null when it is not set. */
export function picturesDir() {
  const dir = process.env.ONUS_PICTURES;
  if (!dir) return null;
  mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Saves full-page pictures of `pages` ({ name, url }) into $ONUS_PICTURES
 * at desktop and phone widths, with headless Chromium (playwright-core from
 * apps/web, the browser `bun run ui:browser` installs). Returns the files.
 */
export async function pictures(pages) {
  const dir = picturesDir();
  if (dir === null) return [];
  const require = createRequire(join(ROOT, "apps/web/package.json"));
  const { chromium } = require("playwright-core");
  const browser = await chromium.launch();
  const files = [];
  try {
    for (const [width, label] of [
      [1440, "desktop"],
      [390, "phone"],
    ]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      for (const p of pages) {
        await page.goto(p.url, { waitUntil: "load" });
        const file = join(dir, `${p.name}.${label}.png`);
        await page.screenshot({ path: file, fullPage: true });
        files.push(file);
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return files;
}
