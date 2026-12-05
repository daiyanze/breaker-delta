// Helper for the skip-link checks (not a check): the local site over the
// fixtures (site.ts, started with Bun) and headless Chromium (playwright-core
// from apps/web, the browser `bun run ui:browser` installs). Every check runs
// from the repository root, needs no network, and leaves no file behind
// except pictures saved into $ONUS_PICTURES.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
process.chdir(ROOT);

const require = createRequire(join(ROOT, "apps/web/package.json"));
const { chromium } = require("playwright-core");

/** The enabled languages: one strings file each in apps/web/src/core/strings. */
export const LANGS = readdirSync(join(ROOT, "apps/web/src/core/strings"))
  .filter((f) => /^[a-z]{2}(-[A-Za-z]+)?\.ts$/.test(f))
  .map((f) => f.replace(/\.ts$/, ""))
  .sort((a, b) => (a === "en" ? -1 : b === "en" ? 1 : a.localeCompare(b)));

export const DESKTOP = 1280;
export const PHONE = 390;
const FOCUSABLE =
  "a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]";
const QUIET_CSS =
  "*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}";

export const inLang = (path, lang) => (lang === "en" ? path : `/${lang}${path}`);

export function fail(message) {
  console.log(`FAIL: ${message}`);
  process.exit(1);
}

/** Starts site.ts for the checkout at `root`; resolves `{ url, placeholder, sets, stop }`. */
async function startSite(root = ROOT) {
  const child = spawn("bun", [join(ROOT, "acceptance/skip-link/site.ts"), root], {
    cwd: root,
    stdio: ["pipe", "pipe", "inherit"],
  });
  const info = await new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error("site did not start in 60 s")), 60_000);
    child.on("exit", (code) => no(new Error(`site exited with ${code}`)));
    child.on("error", (error) => no(error));
    createInterface({ input: child.stdout }).once("line", (line) => {
      clearTimeout(timer);
      ok(JSON.parse(line));
    });
  });
  return {
    ...info,
    stop() {
      child.stdin.end();
      child.kill("SIGTERM");
    },
  };
}

/**
 * The checkout where this branch left develop, unpacked into a temporary
 * folder with its own dependencies (no network: Bun's cache). `done()`
 * removes it.
 */
export function baseCheckout() {
  const git = (args) => spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
  // The newest of the merge bases with develop and origin/develop: a local
  // develop can be behind.
  let base = "";
  for (const ref of ["origin/develop", "develop"]) {
    const r = git(["merge-base", "HEAD", ref]);
    const found = r.status === 0 ? r.stdout.trim() : "";
    if (!found) continue;
    if (!base || git(["merge-base", "--is-ancestor", base, found]).status === 0) base = found;
  }
  if (!base) throw new Error("no merge base with develop");
  const dir = mkdtempSync(join(tmpdir(), "skip-link-base-"));
  const done = () => rmSync(dir, { recursive: true, force: true });
  try {
    const archive = spawnSync("sh", ["-c", `git archive ${base} | tar -x -C "${dir}"`], {
      cwd: ROOT,
      encoding: "utf8",
    });
    if (archive.status !== 0) throw new Error(`git archive failed: ${archive.stderr}`);
    const install = spawnSync("bun", ["install", "--frozen-lockfile"], {
      cwd: dir,
      encoding: "utf8",
    });
    if (install.status !== 0) throw new Error(`bun install failed: ${install.stderr}`);
  } catch (error) {
    done();
    throw error;
  }
  return { dir, base, done };
}

/** Starts the site (and the base's, if `withBase`) and a browser. */
export async function start({ withBase = false } = {}) {
  const site = await startSite();
  let base = null;
  let baseSite = null;
  let browser;
  try {
    if (withBase) {
      base = baseCheckout();
      baseSite = await startSite(base.dir);
    }
    browser = await chromium.launch();
  } catch (error) {
    site.stop();
    baseSite?.stop();
    base?.done();
    throw error;
  }
  const close = async () => {
    await browser.close().catch(() => {});
    site.stop();
    baseSite?.stop();
    // The base site must let go of its files before they are removed.
    await new Promise((r) => setTimeout(r, 300));
    base?.done();
  };
  return { site, baseSite, base, browser, close };
}

/** Runs `body` with everything up, and always cleans up. */
export async function run(body, options) {
  let env;
  try {
    env = await start(options);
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
 * Opens `href` in a fresh context: fonts swap in (so `font-display:
 * optional` cannot make two loads differ), no animation, every font loaded.
 */
export async function open(
  browser,
  href,
  { width = DESKTOP, height = 800, scheme = "light" } = {},
) {
  const context = await browser.newContext({
    viewport: { width, height },
    colorScheme: scheme,
    locale: "en-US",
    reducedMotion: "reduce",
  });
  await context.route(/\.css(\?.*)?$/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /font-display\s*:\s*[a-z-]+/gi,
      "font-display:swap",
    );
    await route.fulfill({ response, body });
  });
  const page = await context.newPage();
  const response = await page.goto(href, { waitUntil: "networkidle" });
  const html = (response?.headers()["content-type"] ?? "").includes("text/html");
  if (html) {
    await page.addStyleTag({ content: QUIET_CSS });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.fonts].map((f) => f.load().catch(() => {})));
      await document.fonts.ready;
    });
  }
  return { page, context, html, status: response?.status() ?? 0 };
}

/**
 * Every page a reader can open, in every enabled language: the front page,
 * an earlier edition, a topic, the track record, search with and without a
 * query, sources and a source group, echoes, changes, about, privacy,
 * terms, a topic that does not exist (the HTML not-found page); the front
 * page of every other fixture set; and the placeholder page. The edition,
 * topic and group are the first ones the site links to.
 */
export async function pagesOf(env) {
  const { site, browser } = env;
  const pages = [];
  for (const lang of LANGS) {
    const { page, context } = await open(browser, site.url + inLang("/", lang));
    const first = (sel) =>
      page.evaluate((s) => {
        const a = document.querySelector(s);
        return a ? new URL(a.href).pathname : null;
      }, sel);
    const edition = await first('a[href*="/edition/"]');
    const topic = await first('a[href*="/topic/"]');
    await page.goto(site.url + inLang("/sources", lang), { waitUntil: "networkidle" });
    // The first group whose page opens (some listed groups have no page).
    const group = await page.evaluate(async () => {
      for (const a of document.querySelectorAll('main a[href*="/sources/"]')) {
        const p = new URL(a.href).pathname;
        if (!/\/sources\/[^/]+$/.test(p)) continue;
        if ((await fetch(p, { headers: { accept: "text/html" } })).status === 200) return p;
      }
      return null;
    });
    await context.close();
    const paths = [
      inLang("/", lang),
      edition,
      topic,
      inLang("/record", lang),
      inLang("/search", lang),
      inLang("/search?q=a", lang),
      inLang("/sources", lang),
      group,
      inLang("/echoes", lang),
      inLang("/changes", lang),
      inLang("/about", lang),
      inLang("/privacy", lang),
      inLang("/terms", lang),
      inLang("/topic/no-such-topic", lang),
    ];
    for (const p of paths) if (p) pages.push({ lang, path: p, url: site.url + p, label: p });
  }
  for (const set of site.sets) {
    if (set === "busy") continue;
    pages.push({
      lang: "en",
      path: `/?set=${set}`,
      url: `${site.url}/?set=${set}`,
      label: `/?set=${set}`,
    });
  }
  pages.push({
    lang: "en",
    path: "/",
    url: `${site.placeholder}/`,
    label: "placeholder /",
    placeholder: true,
  });
  return pages;
}

/** In the page: what has focus, and whether it is a link to the page's one `<main>`. */
export function focusInfo(page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    const mains = [...document.querySelectorAll("main")];
    const main = mains.length === 1 ? mains[0] : null;
    const href = el?.getAttribute?.("href") ?? "";
    const target = href.startsWith("#") ? decodeURIComponent(href.slice(1)) : null;
    const describe = (e) =>
      !e || e === document.body
        ? "nothing (body)"
        : `<${e.tagName.toLowerCase()}${e.id ? ` id="${e.id}"` : ""}${e.className && typeof e.className === "string" ? ` class="${e.className}"` : ""}> "${(e.innerText ?? e.textContent ?? "").trim().slice(0, 40)}"`;
    return {
      what: describe(el),
      mains: mains.length,
      mainId: main?.id ?? "",
      isSkip:
        el?.tagName === "A" &&
        target !== null &&
        main !== null &&
        main.id !== "" &&
        target === main.id,
    };
  });
}

/** In the page: whether the focused element can be seen, and its box. */
export function visibility(page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    const r = el.getBoundingClientRect();
    let opacity = 1;
    for (let e = el; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
    const s = getComputedStyle(el);
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    const problems = [];
    if (r.width < 20 || r.height < 12) problems.push(`it is ${r.width}x${r.height} px`);
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) {
      problems.push(
        `it is not inside the window (${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)})`,
      );
    }
    if (s.visibility !== "visible") problems.push(`visibility is ${s.visibility}`);
    if (opacity < 0.9) problems.push(`opacity is ${opacity}`);
    if (s.clipPath !== "none" || (s.clip !== "auto" && s.position.match(/absolute|fixed/))) {
      problems.push(`it is clipped (clip ${s.clip}, clip-path ${s.clipPath})`);
    }
    if (!(hit && (hit === el || el.contains(hit))))
      problems.push("something else is drawn over it");
    if ((el.innerText ?? "").trim() === "") problems.push("it shows no text");
    return {
      problems,
      rect: { x: r.left, y: r.top, width: r.width, height: r.height },
      text: (el.innerText ?? "").trim(),
      label: el.getAttribute("aria-label"),
    };
  });
}

/** Where pictures go: $ONUS_PICTURES, or null when it is not set. */
export function picturesDir() {
  const dir = process.env.ONUS_PICTURES;
  if (!dir) return null;
  mkdirSync(dir, { recursive: true });
  return dir;
}

export const slug = (s) => s.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "front";

/** In the page: the visible tabbable elements inside `<main>`, in tab order. */
export const tabbablesInMain = (page) =>
  page.evaluate((sel) => {
    const main = document.querySelector("main");
    if (!main) return [];
    const all = [...main.querySelectorAll(sel)].filter((e) => {
      if (e.tabIndex < 0 || e.disabled) return false;
      if (e.closest("[inert]")) return false;
      const s = getComputedStyle(e);
      return s.visibility === "visible" && e.getClientRects().length > 0;
    });
    const positive = all.filter((e) => e.tabIndex > 0).sort((a, b) => a.tabIndex - b.tabIndex);
    return [...positive, ...all.filter((e) => e.tabIndex === 0)].map((e) => {
      e.dataset.skipCheck = e.dataset.skipCheck ?? String(Math.random()).slice(2);
      return e.dataset.skipCheck;
    });
  }, FOCUSABLE);
