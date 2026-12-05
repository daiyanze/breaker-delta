// Helper (not a check): headless Chromium (playwright-core, from apps/web)
// on the desk's sign-in page of a site started by `launch.mjs`, and what the
// checks share: the approved strings, typing a password the way a person
// does, and every state of board 45 (design/boards/DeskSignin2.dc.html)
// reached on the real site, each recognised by what it shows.
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { EDITOR, launch } from "./launch.mjs";

const require = createRequire(join(process.cwd(), "apps/web/package.json"));
const { chromium } = require("playwright-core");

/** `design/strings/desk-signin.json`: { en, zh, ja }, 16 keys each. */
export const STRINGS = JSON.parse(readFileSync("design/strings/desk-signin.json", "utf8"));
export const LANGS = ["en", "zh", "ja"];
export const DESKTOP = { width: 1440, height: 1000 };
export const PHONE = { width: 390, height: 844 };
/** Someone the sign-in proxy let through who is not on DESK_EDITORS. */
export const OUTSIDER = "visitor@example.test";
/** A client address that is not this machine, as a proxy in front reports it. */
export const OTHER_ADDRESS = "203.0.113.7";
export { EDITOR };

/** Text with every space removed: Chinese and Japanese put none between parts. */
export const squash = (text) => String(text).replace(/\s+/g, "");
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The approved "wrong" sentence, with any number of tries left. */
export function wrongPattern(lang) {
  const s = literal(squash(STRINGS[lang].wrong))
    .replace("4attempts", "(\\d+)attempts?")
    .replace(/(?<!\d)4(?!\d)/, "(\\d+)");
  return new RegExp(s);
}

/** The approved "paused" sentence with any clock time; `zone` allows a time zone after it. */
export function pausedPattern(lang, zone = false) {
  const time = `(\\d{1,2}):(\\d{2})${zone ? "(?:UTC|GMT|JST|[+-]\\d{2}:?\\d{2})?" : ""}`;
  return new RegExp(literal(squash(STRINGS[lang].many)).replace("14:32", time));
}

export async function browser() {
  return chromium.launch();
}

/** A new page on `site` in `lang`, with the method's front-door headers plus `headers`. */
export async function newPage(b, site, options = {}) {
  const lang = options.lang ?? "en";
  const context = await b.newContext({
    viewport: options.viewport ?? DESKTOP,
    colorScheme: options.colorScheme ?? "light",
    locale: lang === "en" ? "en-US" : lang === "zh" ? "zh-CN" : "ja-JP",
    timezoneId: options.timezoneId ?? "UTC",
    extraHTTPHeaders: { "accept-language": lang, ...site.headers, ...(options.headers ?? {}) },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  return { context, page };
}

/** What a person can read on the page, spaces removed. */
export async function seen(page) {
  return squash(await page.evaluate(() => document.body.innerText));
}

/**
 * The text a person reads outside the top bar, the headings and pictures:
 * the visible text nodes, spaces removed.
 */
export async function sentenceText(page) {
  const text = await page.evaluate(() => {
    const out = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (n.textContent.trim() === "") continue;
      const el = n.parentElement;
      if (!el || el.closest("header, [role=banner], h1, h2, h3, h4, h5, h6, svg, script, style"))
        continue;
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1) continue;
      out.push(n.textContent);
    }
    return out.join("");
  });
  return squash(text);
}

/** Visible elements matching `locator`. */
async function visible(locator) {
  const out = [];
  for (let i = 0; i < (await locator.count()); i++) {
    if (await locator.nth(i).isVisible()) out.push(locator.nth(i));
  }
  return out;
}

export const passwordFields = (page) => visible(page.locator("input[type=password]"));
export const openButtons = (page, lang) =>
  visible(page.getByRole("button", { name: STRINGS[lang].open, exact: true }));
/** The enter button of the three methods without a password: a button or a link. */
export async function goControls(page, lang) {
  const name = STRINGS[lang].go;
  return [
    ...(await visible(page.getByRole("button", { name, exact: true }))),
    ...(await visible(page.getByRole("link", { name, exact: true }))),
  ];
}
/** Board 45's page heading, "Open the desk", as the page's first-level heading. */
export const heading = (page, lang) =>
  visible(page.getByRole("heading", { level: 1, name: STRINGS[lang].open, exact: true }));
/** The cat on the left of board 45: the Mascot component, or any picture outside the top bar. */
export async function cat(page) {
  for (const el of await visible(page.locator("[data-mascot], svg[role=img], img"))) {
    if (await el.evaluate((n) => n.closest("header, [role=banner]") === null)) return el;
  }
  return null;
}

/** Whether a person could type a password and send it from this page. */
export async function canSubmitPassword(page, lang) {
  let field = false;
  for (const f of await passwordFields(page)) if (await f.isEnabled()) field = true;
  let button = false;
  for (const btn of await openButtons(page, lang)) if (await btn.isEnabled()) button = true;
  return field && button;
}

/** Types `value` into the password field and sends it with Enter, as a person does. */
export async function submitPassword(page, value) {
  const field = (await passwordFields(page))[0];
  if (!field) throw new Error(`no password field on ${page.url()}`);
  await field.fill(value);
  await Promise.all([page.waitForEvent("load", { timeout: 15000 }), field.press("Enter")]);
  await page.waitForLoadState("networkidle");
}

/**
 * The desk's front door: `/admin`; when that is already the desk (the
 * methods without a password may skip the page), `/admin/sign-in`.
 */
export async function openFrontDoor(page, site, lang) {
  await page.goto(`${site.site}/admin`, { waitUntil: "networkidle" });
  if ((await goControls(page, lang)).length > 0 || (await passwordFields(page)).length > 0) return;
  if ((await page.getByRole("tab").count()) > 0) {
    await page.goto(`${site.site}/admin/sign-in`, { waitUntil: "networkidle" });
  }
}

/** Saves a picture when `$ONUS_PICTURES` is set; returns its path or null. */
export async function picture(page, name) {
  const dir = process.env.ONUS_PICTURES;
  if (!dir) return null;
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `desk-signin-${name}.png`);
  await page.screenshot({ path, fullPage: true });
  return path;
}

/** Runs in the page: colour helpers (rgba, WCAG luminance and contrast, the colour behind). */
export const COLOUR_HELPERS = `
  const rgba = (s) => {
    const m = /rgba?\\(([^)]+)\\)/.exec(s || "");
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const behind = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const c = rgba(getComputedStyle(e).backgroundColor);
      if (c && c[3] > 0.5) return c;
    }
    return rgba(getComputedStyle(document.documentElement).backgroundColor) || [255, 255, 255, 1];
  };
`;

/** The smallest element whose text holds `pattern` (squashed): where a message is drawn. */
export async function messageElement(page, pattern) {
  const source = pattern instanceof RegExp ? pattern.source : literal(squash(pattern));
  const handle = await page.evaluateHandle((src) => {
    const re = new RegExp(src);
    let best = null;
    for (const el of document.body.querySelectorAll("*")) {
      // Only HTML elements: SVG drawings (the cat, icons) have no innerText.
      if (!(el instanceof HTMLElement) || !el.checkVisibility()) continue;
      if (re.test((el.innerText ?? "").replace(/\s+/g, ""))) best = el;
    }
    return best;
  }, source);
  return handle.asElement();
}

/**
 * Problems with the state named `state` on `page` in `lang` (none: the
 * page shows that state as board 45 draws it).
 */
export async function stateProblems(page, state, lang) {
  const s = STRINGS[lang];
  const text = await seen(page);
  const problems = [];
  const needHeading = async () => {
    if ((await heading(page, lang)).length === 0)
      problems.push(`no first-level heading "${s.open}"`);
  };
  const noPassword = async () => {
    if ((await passwordFields(page)).length > 0) problems.push("a password field is shown");
  };
  const needGo = async () => {
    if ((await goControls(page, lang)).length === 0) problems.push(`no "${s.go}" button`);
  };
  switch (state) {
    case "password-form":
      await needHeading();
      if ((await passwordFields(page)).length === 0) problems.push("no password field");
      if ((await openButtons(page, lang)).length === 0) problems.push(`no "${s.open}" button`);
      if (!text.includes(squash(s.forgot))) problems.push(`"${s.forgot}" is not shown`);
      break;
    case "password-wrong":
      await needHeading();
      if (!wrongPattern(lang).test(text)) problems.push(`no "${s.wrong}" message`);
      if ((await passwordFields(page)).length === 0) problems.push("no password field");
      break;
    case "password-paused":
      if (!pausedPattern(lang).test(text)) problems.push(`no "${s.many}" message`);
      if (await canSubmitPassword(page, lang)) problems.push("a password can still be sent");
      break;
    case "local-in":
      if (!text.includes(squash(s.local))) problems.push(`"${s.local}" is not shown`);
      await needGo();
      await noPassword();
      break;
    case "local-other": {
      const said = await sentenceText(page);
      if (said !== squash(s.localx)) problems.push(`the page says "${said}", not "${s.localx}"`);
      break;
    }
    case "access-in":
      if (!text.includes(squash(`${s.cfA}${EDITOR}${s.end}`)))
        problems.push(`"${s.cfA}${EDITOR}${s.end}" is not shown`);
      await needGo();
      await noPassword();
      break;
    case "proxy-in":
      if (!text.includes(squash(`${s.pxA}${EDITOR}${s.end}`)))
        problems.push(`"${s.pxA}${EDITOR}${s.end}" is not shown`);
      await needGo();
      await noPassword();
      break;
    case "proxy-unlisted":
      if (!text.includes(squash(`${OUTSIDER}${s.nl}`)))
        problems.push(`"${OUTSIDER}${s.nl}" is not shown`);
      if (!text.includes(squash(s.ask))) problems.push(`"${s.ask}" is not shown`);
      break;
    default:
      throw new Error(`unknown state ${state}`);
  }
  return problems;
}

/** The states of board 45, grouped by the sign-in method the site runs with. */
export const STATES = {
  password: ["password-form", "password-wrong", "password-paused"],
  local: ["local-in", "local-other"],
  access: ["access-in"],
  proxy: ["proxy-in", "proxy-unlisted"],
};

/** Brings a fresh page to `state`: the request a person's visit makes, and what they type. */
async function reach(page, site, state, lang) {
  if (state === "password-wrong") {
    await openFrontDoor(page, site, lang);
    await submitPassword(page, "not-the-password");
    return;
  }
  if (state === "password-paused") {
    await openFrontDoor(page, site, lang);
    for (let i = 0; i < 6; i++) {
      if (pausedPattern(lang).test(await seen(page))) return;
      if ((await passwordFields(page)).length === 0) return;
      await submitPassword(page, `not-the-password-${i}`);
    }
    return;
  }
  await openFrontDoor(page, site, lang);
}

const HEADERS = {
  "local-other": { "x-forwarded-for": OTHER_ADDRESS },
  "proxy-unlisted": { "x-forwarded-user": OUTSIDER },
};

/**
 * Starts the site once per method and, for every state, every language in
 * `langs` and every set of browser options in `contexts`, opens a fresh
 * page at that state and calls `visit(page, { state, lang, label })`.
 * A password state is reached in order: the form, one wrong try per page,
 * then the pause. A page that does not show its state is a problem and is
 * not visited, unless `always`; `first(page, info)` runs on every page
 * before that (to take its picture). Returns the problems found.
 */
export async function eachState(
  { langs = ["en"], contexts = [{ label: "" }], always = false, first = null },
  visit,
) {
  const problems = [];
  const b = await browser();
  try {
    for (const [method, states] of Object.entries(STATES)) {
      const site = await launch(method);
      try {
        for (const state of states) {
          for (const lang of langs) {
            for (const { label, ...options } of contexts) {
              const { context, page } = await newPage(b, site, {
                ...options,
                lang,
                headers: HEADERS[state] ?? {},
              });
              try {
                await reach(page, site, state, lang);
                if (first) await first(page, { state, lang, label, site });
                const where = `${state}, ${lang}${label ? `, ${label}` : ""}`;
                const found = always ? [] : await stateProblems(page, state, lang);
                if (found.length > 0) {
                  problems.push(...found.map((p) => `${where}: ${p}`));
                  continue;
                }
                const more = await visit(page, { state, lang, label, site });
                problems.push(...(more ?? []).map((p) => `${where}: ${p}`));
              } catch (err) {
                problems.push(`${state}, ${lang}: ${String(err.message).split("\n")[0]}`);
              } finally {
                await context.close();
              }
            }
          }
        }
      } finally {
        await site.stop();
      }
    }
  } finally {
    await b.close();
  }
  return problems;
}
