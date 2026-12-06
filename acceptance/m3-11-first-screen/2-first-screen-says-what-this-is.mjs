/**
 * Criterion: a first-time visitor can tell what this is from the first
 * screen of the front page without scrolling; if not, one line is added to
 * the masthead (#110).
 *
 * The local site over the fixtures, in headless Chromium, with no cookie or
 * stored state (a first visit). The front page of every enabled language
 * (`/` for English), in every fixture set that serves it, at 375x812 (phone)
 * and 1280x800 (desktop), not scrolled. Inside the masthead (the page's
 * banner: `<header>` or role=banner) there must be a line of plain text, not
 * a link, button, menu or navigation, that:
 *   - is drawn entirely inside the first screen, on top (not covered), not
 *     transparent, at 12 px or larger;
 *   - is a sentence, not a label: 6 words or more, or 8 Han/kana characters
 *     or more in Chinese and Japanese;
 *   - says the same in every fixture set and at both sizes, so it describes
 *     the site and not the current run (the date, "16 waves up" and the sea
 *     state change with the run).
 * Pictures of each first screen go to $ONUS_PICTURES.
 */
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
process.chdir(ROOT);

const SCREENS = [
  { name: "phone", width: 375, height: 812 },
  { name: "desktop", width: 1280, height: 800 },
];

const LANGS = readdirSync(join(ROOT, "apps/web/src/core/strings"))
  .filter((f) => /^[a-z]{2}(-[A-Za-z]+)?\.ts$/.test(f))
  .map((f) => f.replace(/\.ts$/, ""))
  .sort((a, b) => (a === "en" ? -1 : b === "en" ? 1 : a.localeCompare(b)));

function startSite() {
  const child = spawn("bun", [join(HERE, "site.ts")], {
    cwd: ROOT,
    stdio: ["pipe", "pipe", "inherit"],
  });
  return new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error("site did not start in 60 s")), 60_000);
    child.on("exit", (code) => no(new Error(`site exited with ${code}`)));
    child.on("error", no);
    createInterface({ input: child.stdout }).once("line", (line) => {
      clearTimeout(timer);
      ok({
        ...JSON.parse(line),
        stop() {
          child.stdin.end();
          child.kill("SIGTERM");
        },
      });
    });
  });
}

/** In the page: every plain-text line drawn in the banner inside the first screen. */
function bannerLines() {
  const banner = document.querySelector('header, [role="banner"]');
  if (!banner) return { banner: false, lines: [] };
  const SKIP = 'a, button, summary, nav, label, select, input, rt, [aria-hidden="true"], [hidden]';
  const blockOf = (el) => {
    let e = el;
    while (e !== banner && getComputedStyle(e).display.startsWith("inline")) e = e.parentElement;
    return e;
  };
  const blocks = new Map();
  const walk = document.createTreeWalker(banner, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement;
    if (el.closest(SKIP)) continue;
    const closed = el.closest("details:not([open])");
    if (closed) continue;
    const block = blockOf(el);
    if (!blocks.has(block)) blocks.set(block, []);
    blocks.get(block).push(n);
  }
  const lines = [];
  for (const [block, nodes] of blocks) {
    const text = nodes
      .map((n) => n.textContent)
      .join("")
      .replace(/\s+/g, " ")
      .trim();
    const problems = [];
    for (const n of nodes) {
      const el = n.parentElement;
      const s = getComputedStyle(el);
      let opacity = 1;
      for (let e = el; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
      const range = document.createRange();
      range.selectNodeContents(n);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      if (rects.length === 0 || s.visibility !== "visible") {
        problems.push("not drawn");
        continue;
      }
      for (const r of rects) {
        if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
          problems.push("outside the first screen");
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!hit || !(hit === el || el.contains(hit) || hit.contains(el))) problems.push("covered");
      }
      if (opacity < 0.9) problems.push("transparent");
      if (Number.parseFloat(s.fontSize) < 12) problems.push(`${s.fontSize} type`);
    }
    lines.push({ text, problems: [...new Set(problems)], tag: block.tagName.toLowerCase() });
  }
  return { banner: true, lines };
}

const isSentence = (text) => {
  const cjk = (text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu) ?? []).length;
  return cjk >= 8 || text.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length >= 6;
};

let site;
let browser;
try {
  const require = createRequire(join(ROOT, "apps/web/package.json"));
  const { chromium } = require("playwright-core");
  site = await startSite();
  browser = await chromium.launch();
} catch (error) {
  site?.stop();
  console.log(`SETUP ERROR: ${error.message}`);
  process.exit(2);
}

const pictures = process.env.ONUS_PICTURES || null;
if (pictures) mkdirSync(pictures, { recursive: true });

const problems = [];
const found = [];
let loads = 0;
try {
  for (const lang of LANGS) {
    const path = lang === "en" ? "/" : `/${lang}/`;
    // Per screen: the qualifying lines seen on every set's front page.
    let common = null;
    const seen = [];
    for (const set of site.sets) {
      const query = set === "busy" ? "" : `?set=${set}`;
      for (const screen of SCREENS) {
        const context = await browser.newContext({
          viewport: { width: screen.width, height: screen.height },
          locale: lang === "en" ? "en-US" : lang,
          reducedMotion: "reduce",
        });
        const page = await context.newPage();
        const response = await page.goto(site.url + path + query, { waitUntil: "networkidle" });
        if ((response?.status() ?? 0) !== 200) {
          await context.close();
          if (set === "busy") problems.push(`${path}: answers ${response?.status()}`);
          continue;
        }
        await page.evaluate(() => document.fonts.ready);
        loads += 1;
        const { banner, lines } = await page.evaluate(bannerLines);
        if (pictures) {
          await page.screenshot({
            path: join(pictures, `first-screen-${lang}-${set}-${screen.name}.png`),
          });
        }
        await context.close();
        if (!banner) {
          problems.push(`${path}${query} (${screen.name}): no <header> or role=banner`);
          common = new Set();
          continue;
        }
        const good = lines.filter((l) => l.problems.length === 0 && isSentence(l.text));
        for (const l of lines)
          seen.push(`${l.text}${l.problems.length ? ` [${l.problems.join(", ")}]` : ""}`);
        const texts = new Set(good.map((l) => l.text));
        common = common === null ? texts : new Set([...common].filter((t) => texts.has(t)));
      }
    }
    if (common && common.size > 0) {
      found.push(`${lang}: "${[...common][0]}"`);
    } else {
      const shown = [...new Set(seen)]
        .slice(0, 8)
        .map((t) => `"${t}"`)
        .join(", ");
      problems.push(
        `${path}: the masthead has no line that says what this is on the first screen at 375x812 and 1280x800 in every fixture set (masthead text: ${shown || "none"})`,
      );
    }
  }
} catch (error) {
  problems.push(error.message);
}
await browser.close().catch(() => {});
site.stop();

if (problems.length > 0) {
  console.log(`FAIL: ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(
  `PASS: on ${loads} first visits to the front page (${LANGS.join(", ")}; every fixture set; 375x812 and 1280x800, not scrolled) the masthead shows a fixed line saying what this is: ${found.join("; ")}`,
);
process.exit(0);
