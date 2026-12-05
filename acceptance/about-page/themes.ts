/**
 * Check 4: the about page is correct in the light and the dark theme (the
 * system's choice, emulated in Chromium), at 1440 and 390 px.
 *
 * In each theme: the page is on that theme's `paper`; headings are `ink`;
 * every piece of text in the content reads against what is behind it (WCAG
 * contrast 4.5:1, 3:1 for large text); the comic and the decay chart are
 * drawn only in that theme's token colours, and in other colours than in
 * the other theme. Colours come from design/system/tokens.json. Saves a
 * full-page picture in each theme at each width in $ONUS_PICTURES.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ABOUT, check, fail, openAbout, picture, ROOT, WIDTHS } from "./harness.ts";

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

/** Every visible text node's element in `main`, with its contrast against what is behind it. */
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

/** Fill and stroke colours used in the drawings: the comic's and the decay chart's. */
const DRAWN = `(() => {
  const main = document.querySelector("main");
  const height = document.querySelector("main #height");
  const sec = height && (height.closest("section") || height.parentElement);
  const svgs = [...main.querySelectorAll('svg[role="img"]')].filter((s) => s.checkVisibility());
  const chart = sec ? [...sec.querySelectorAll('svg[role="img"]')] : [];
  const comic = svgs.filter((s) => !chart.includes(s) && !s.closest("header, footer")).slice(0, 3);
  const seen = new Set();
  for (const svg of [...comic, ...chart]) {
    for (const el of svg.querySelectorAll("path, circle, ellipse, rect, polygon, polyline, line, text")) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      // A stroked open line keeps the initial black fill, which paints nothing.
      const fill = cs.fill === "rgb(0, 0, 0)" && cs.stroke !== "none" && el.tagName !== "text" ? "none" : cs.fill;
      for (const v of [fill, cs.stroke])
        if (v && v !== "none" && !v.startsWith("url") && v !== "rgba(0, 0, 0, 0)") seen.add(v);
    }
  }
  return { count: comic.length + chart.length, colours: [...seen] };
})()`;

await check(async (site, browser) => {
  const drawn: Record<Theme, string> = { light: "", dark: "" };
  let pictures = 0;
  for (const theme of ["light", "dark"] as const) {
    const colours = palette(theme);
    const tokenOf = (rgb: string) => [...colours].find(([, v]) => v === rgb)?.[0];
    for (const [name, width] of Object.entries(WIDTHS)) {
      const where = `${theme} ${name}`;
      const context = await browser.newContext({
        colorScheme: theme,
        viewport: { width, height: 900 },
      });
      const page = await context.newPage();
      await openAbout(page, site.url + ABOUT, `${where}: `);

      const bg = await page.evaluate(() => {
        const own = getComputedStyle(document.body).backgroundColor;
        return own === "rgba(0, 0, 0, 0)"
          ? getComputedStyle(document.documentElement).backgroundColor
          : own;
      });
      if (bg !== colours.get("paper"))
        fail(`${where}: the page is ${bg}, not ${theme} paper ${colours.get("paper")}`);

      const heads = (await page
        .locator("main h1, main h2")
        .evaluateAll((hs) =>
          hs
            .filter((h) => h.checkVisibility())
            .map((h) => [(h.textContent ?? "").trim().slice(0, 30), getComputedStyle(h).color]),
        )) as [string, string][];
      for (const [text, c] of heads)
        if (c !== colours.get("ink"))
          fail(`${where}: heading "${text}" is ${c} (${tokenOf(c) ?? "no token"}), not ink`);

      for (const t of (await page.evaluate(READ_TEXT)) as {
        text: string;
        ratio: number;
        large: boolean;
      }[])
        if (t.ratio < (t.large ? 3 : 4.5))
          fail(`${where}: "${t.text}" has contrast ${t.ratio.toFixed(2)}:1`);

      const art = (await page.evaluate(DRAWN)) as { count: number; colours: string[] };
      if (art.count < 4)
        fail(`${where}: found ${art.count} drawings, not the comic's three and the decay chart`);
      const strays = art.colours.filter((c) => tokenOf(c) === undefined);
      if (strays.length > 0)
        fail(`${where}: the drawings use ${strays.join(", ")}, not ${theme} token colours`);
      if (name === "desktop") drawn[theme] = art.colours.sort().join(" ");

      const file = picture(`about.${theme}.${name}.png`);
      if (file) {
        await page.screenshot({ path: file, fullPage: true });
        pictures++;
      }
      await context.close();
    }
  }
  if (drawn.light === drawn.dark) fail("the drawings use the same colours in both themes");
  return `light and dark at 1440 and 390 px: paper ground, ink headings, all content text readable, comic and decay chart in token colours that follow the theme${pictures ? `; ${pictures} pictures saved` : ""}`;
});
