// Helper (not a check): headless Chromium (playwright-core, from apps/web)
// on the desk of a site started by `launch.mjs`, and what the checks share:
// the approved strings, signing in, finding the tabs and the language
// switch the way a person would, by what they show.
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(join(process.cwd(), "apps/web/package.json"));
const { chromium } = require("playwright-core");

/** `design/strings/desk-shell.json`: { en, zh, ja }, 102 keys each. */
export const STRINGS = JSON.parse(readFileSync("design/strings/desk-shell.json", "utf8"));
export const LANGS = ["en", "zh", "ja"];
/** What each language calls itself in a language menu. */
export const LANGUAGE_NAMES = { en: "English", zh: "中文", ja: "日本語" };
/** The five tabs, in order, by the start of their label (t2 carries a count). */
export const TAB_KEYS = ["t1", "t2", "t3", "t4", "t5"];
export const DESKTOP = { width: 1440, height: 1000 };
export const PHONE = { width: 390, height: 844 };

export async function browser() {
  return chromium.launch();
}

/**
 * A signed-in desk page. `site` is from `launch()`; the method's headers go
 * on every request, and the password method signs in through its form.
 */
export async function openDesk(b, site, options = {}) {
  const context = await b.newContext({
    viewport: options.viewport ?? DESKTOP,
    colorScheme: options.colorScheme ?? "light",
    locale: options.locale ?? "en-US",
    extraHTTPHeaders: { "accept-language": options.acceptLanguage ?? "en", ...site.headers },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await page.goto(`${site.site}/admin`, { waitUntil: "networkidle" });
  if (site.password !== null && (await page.locator('input[type="password"]').count()) > 0) {
    await page.locator('input[type="password"]').first().fill(site.password);
    await Promise.all([
      page.waitForURL((u) => !u.pathname.endsWith("/sign-in"), { timeout: 10000 }),
      page.locator('input[type="password"]').first().press("Enter"),
    ]);
    await page.waitForLoadState("networkidle");
  }
  if (!(await page.locator("body").innerText()).includes(STRINGS.en.signed.split("[")[0].trim())) {
    const lang = await page.locator("html").getAttribute("lang");
    if (lang === "en" || lang === null) throw new Error(`the desk did not open (${page.url()})`);
  }
  return { context, page };
}

/** What a person can read on the page: the rendered text, spaces collapsed. */
export async function visibleText(page) {
  const text = await page.evaluate(() => document.body.innerText);
  return text.replace(/\s+/g, " ");
}

/** The visible tabs, in order: their names and whether each is selected. */
export async function tabs(page) {
  const all = page.getByRole("tab");
  const out = [];
  for (let i = 0; i < (await all.count()); i++) {
    const tab = all.nth(i);
    if (!(await tab.isVisible())) continue;
    out.push({
      name: ((await tab.innerText()) || "").replace(/\s+/g, " ").trim(),
      selected: (await tab.getAttribute("aria-selected")) === "true",
      locator: tab,
    });
  }
  return out;
}

/** Problems with the five tabs in `lang` (none: Settings ... Scans, in order, are there). */
export async function tabProblems(page, lang) {
  const found = await tabs(page);
  const want = TAB_KEYS.map((k) => STRINGS[lang][k].replace(/\s*[(（].*$/, ""));
  const names = found.map((t) => t.name);
  const ok = want.every((w, i) => names[i]?.startsWith(w));
  return ok ? [] : [`tabs shown: [${names.join(" | ")}], wanted [${want.join(" | ")}]`];
}

/** The top bar: the first header of the page, or the banner landmark. */
export function topBar(page) {
  return page.locator("header, [role=banner]").first();
}

/**
 * Switch the desk's language in the page, as a person would: in the top bar,
 * pick the language by its own name, from a select, a link or button, or a
 * menu opened by the control labelled with the desk's "Desk language".
 */
export async function switchLanguage(page, from, to) {
  const bar = topBar(page);
  const scope = (await bar.count()) > 0 ? bar : page;
  const name = LANGUAGE_NAMES[to];
  const select = scope.locator("select").filter({ has: page.locator("option", { hasText: name }) });
  if ((await select.count()) > 0 && (await select.first().isVisible())) {
    await select.first().selectOption({ label: name });
  } else {
    const pick = scope.getByText(name, { exact: true });
    if (!((await pick.count()) > 0 && (await pick.first().isVisible()))) {
      const opener = scope.getByLabel(STRINGS[from].langLabel).first();
      if ((await opener.count()) === 0) {
        throw new Error(
          `no language switch in the top bar (looked for ${name} and "${STRINGS[from].langLabel}")`,
        );
      }
      await opener.click();
    }
    await scope.getByText(name, { exact: true }).first().click();
  }
  await page.waitForLoadState("networkidle");
}

/** Saves a picture when `$ONUS_PICTURES` is set; returns its path or null. */
export async function picture(page, name) {
  const dir = process.env.ONUS_PICTURES;
  if (!dir) return null;
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `desk-shell-${name}.png`);
  await page.screenshot({ path, fullPage: true });
  return path;
}

/**
 * Runs in the page: colour helpers. `rgb(a)` text to [r, g, b, a]; the
 * relative luminance and contrast ratio of WCAG 2; the colour behind an
 * element (the first ancestor with a background that is not transparent).
 */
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

/** Problems with the desk's frame: the top bar and the five tabs. */
export async function shellProblems(page, lang) {
  const problems = await tabProblems(page, lang);
  if ((await topBar(page).count()) === 0) problems.push("no top bar (header) on the desk");
  return problems;
}

/** The sign-in methods, in the order of the strings ac1 to ac4. */
export const METHOD_KEYS = { local: "ac1", password: "ac2", access: "ac3", proxy: "ac4" };

/**
 * The sign-in method option, found by its label (acL, "Who can open the
 * desk"): a select whose options are the four methods, or four radio
 * buttons named for them. Null when there is none.
 */
export async function signInOption(page, lang) {
  const s = STRINGS[lang];
  const labels = ["ac1", "ac2", "ac3", "ac4"].map((k) => s[k]);
  const select = page.getByLabel(s.acL, { exact: true }).locator("xpath=self::select");
  if ((await select.count()) > 0) {
    const el = select.first();
    return {
      kind: "select",
      element: el,
      options: (await el.locator("option").allInnerTexts()).map((t) => t.trim()),
      selected: async () =>
        (await el.evaluate((n) => n.options[n.selectedIndex]?.text ?? "")).trim(),
      choose: async (i) => el.selectOption({ label: labels[i] }),
      enabled: () => el.isEnabled(),
    };
  }
  const radios = labels.map((l) => page.getByRole("radio", { name: l, exact: true }));
  const present = [];
  for (const r of radios) present.push((await r.count()) > 0);
  if (present.some(Boolean)) {
    const first = radios.find((_, i) => present[i]).first();
    // Every radio of the same group, by the text of its label.
    const options = await first.evaluate((n) =>
      [...document.querySelectorAll(`input[type=radio][name="${CSS.escape(n.name)}"]`)].map((r) =>
        (r.labels?.[0]?.innerText ?? r.getAttribute("aria-label") ?? "").trim(),
      ),
    );
    return {
      kind: "radio",
      element: first,
      options,
      selected: async () => {
        for (let i = 0; i < radios.length; i++) {
          if (present[i] && (await radios[i].first().isChecked())) return labels[i];
        }
        return "";
      },
      choose: async (i) => radios[i].first().check(),
      enabled: () => first.isEnabled(),
    };
  }
  return null;
}
