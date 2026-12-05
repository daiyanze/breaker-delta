/**
 * Check 5: the error states in the light and the dark theme (the system's
 * choice, emulated in Chromium). In each theme the page is on `paper`, the
 * failure title is `ink` and its text `ink-2`, the lifebuoy is drawn only in
 * that theme's token colours and changes with the theme, and every piece of
 * text in the content reads against what is behind it (WCAG contrast 4.5:1,
 * 3:1 for large text). Colours come from design/system/tokens.json. Saves a
 * picture of each state in each theme in $ONUS_PICTURES.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  check,
  fail,
  open,
  PARTIAL_CASES,
  picture,
  ROOT,
  WHOLE_PAGE,
  withFail,
} from "./harness.ts";

type Theme = "light" | "dark";
const tokens = JSON.parse(readFileSync(join(ROOT, "design/system/tokens.json"), "utf8"));
const hex = (h: string) => {
  const n = Number.parseInt(h.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};
const palette = (theme: Theme): Map<string, string> =>
  new Map(
    tokens.color.tokens.map((t: { name: string; value: Record<Theme, string> }) => [
      t.name,
      hex(t.value[theme]),
    ]),
  );

/** Every visible text node's element in `main`, with its colour, the colour behind it, and size. */
const READ_TEXT = `(() => {
  const parse = (c) => { const m = c.match(/[\\d.]+/g) || []; return { r: +m[0], g: +m[1], b: +m[2], a: m[3] === undefined ? 1 : +m[3] }; };
  const behind = (el) => { for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c.a > 0.5) return c; } return parse(getComputedStyle(document.documentElement).backgroundColor); };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const out = [];
  const walk = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement; const text = n.textContent.trim();
    if (!text || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    if (el.closest("svg")) continue;
    const cs = getComputedStyle(el); const fg = parse(cs.color); const bg = behind(el);
    const [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    const size = parseFloat(cs.fontSize); const bold = +cs.fontWeight >= 700;
    out.push({ text: text.slice(0, 40), ratio: (hi + 0.05) / (lo + 0.05), large: size >= 24 || (bold && size >= 18.66) });
  }
  return out;
})()`;

await check(async (site, browser) => {
  const drawn: Record<Theme, string> = { light: "", dark: "" };
  let pictures = 0;
  for (const theme of ["light", "dark"] as const) {
    const colours = palette(theme);
    const tokenOf = (rgb: string) => [...colours].find(([, v]) => v === rgb)?.[0];
    const context = await browser.newContext({
      colorScheme: theme,
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    const shoot = async (label: string) => {
      const file = picture(`${label}.${theme}.png`);
      if (file) {
        await page.screenshot({ path: file, fullPage: true });
        pictures++;
      }
    };
    const readable = async (where: string) => {
      if ((await page.locator("main").count()) === 0) fail(`${theme} ${where}: no page content`);
      const bg = await page.evaluate(() => {
        const own = getComputedStyle(document.body).backgroundColor;
        return own === "rgba(0, 0, 0, 0)"
          ? getComputedStyle(document.documentElement).backgroundColor
          : own;
      });
      if (bg !== colours.get("paper"))
        fail(`${theme} ${where}: the page is ${bg}, not ${theme} paper ${colours.get("paper")}`);
      for (const t of (await page.evaluate(READ_TEXT)) as {
        text: string;
        ratio: number;
        large: boolean;
      }[]) {
        if (t.ratio < (t.large ? 3 : 4.5))
          fail(`${theme} ${where}: "${t.text}" has contrast ${t.ratio.toFixed(2)}:1`);
      }
    };

    // Not found, with the lifebuoy.
    await open(page, `${site.url}/no-such-page`);
    await readable("/no-such-page");
    const art = page.locator('main svg[role="img"]').first();
    if ((await art.count()) === 0) fail(`${theme}: the not-found page has no illustration`);
    const used = (await art.evaluate((svg) => {
      const seen = new Set<string>();
      for (const el of svg.querySelectorAll(
        "path, circle, ellipse, rect, polygon, polyline, line, text",
      )) {
        const cs = getComputedStyle(el);
        if (cs.display === "none") continue;
        for (const v of [cs.fill, cs.stroke])
          if (v && v !== "none" && !v.startsWith("url") && v !== "rgba(0, 0, 0, 0)") seen.add(v);
      }
      return [...seen];
    })) as string[];
    const strays = used.filter((c) => tokenOf(c) === undefined);
    if (strays.length > 0)
      fail(`${theme}: the lifebuoy uses ${strays.join(", ")}, not a ${theme} token colour`);
    if (!used.includes(colours.get("red") as string))
      fail(`${theme}: the lifebuoy has no ${theme} red`);
    drawn[theme] = used.sort().join(" ");
    await shoot("not-found");

    // The page did not load.
    const url = withFail("/", "edition");
    await open(page, site.url + url);
    await readable(url);
    const title = page.locator("main").getByText(WHOLE_PAGE.title, { exact: true });
    const body = page.locator("main").getByText(WHOLE_PAGE.text, { exact: true });
    if ((await title.count()) === 0 || (await body.count()) === 0)
      fail(`${theme} ${url}: the failure message is not shown`);
    const tc = await title.evaluate((el) => getComputedStyle(el).color);
    const bc = await body.evaluate((el) => getComputedStyle(el).color);
    if (tc !== colours.get("ink"))
      fail(`${theme} ${url}: the title is ${tc} (${tokenOf(tc) ?? "no token"}), not ink`);
    if (bc !== colours.get("ink-2"))
      fail(`${theme} ${url}: the text is ${bc} (${tokenOf(bc) ?? "no token"}), not ink-2`);
    await shoot("did-not-load");

    // One section failing.
    for (const { path, fail: query } of PARTIAL_CASES) {
      const u = withFail(path, query);
      const res = await open(page, site.url + u);
      if (res?.status() !== 200)
        fail(`${theme} ${u}: status ${res?.status()}, the page did not render`);
      await readable(u);
      await shoot(`partial-${query}`);
    }
    await context.close();
  }
  if (drawn.light === drawn.dark) fail("the lifebuoy is drawn in the same colours in both themes");
  return `light and dark: paper ground, title ink, text ink-2, lifebuoy in token colours that follow the theme, all content text readable${pictures ? `; ${pictures} pictures saved` : ""}`;
});
