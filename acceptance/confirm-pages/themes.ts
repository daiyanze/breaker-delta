/**
 * Check 3: the two landing states are correct in the light and the dark
 * theme, in English, Chinese and Japanese, at 1440 and 390 px. Each state
 * is found in the catalog (harness.ts) and opened alone with the catalog's
 * `theme=` and, as well, the system's choice emulated in Chromium.
 *
 * In each theme: the page is on that theme's `paper`; the state's headings
 * are `ink`; every piece of text in it, the buttons' included, reads
 * against what is behind it (WCAG contrast 4.5:1, 3:1 for large text);
 * Breaker is drawn with lines that stand out from the paper (3:1). Colours
 * come from design/system/tokens.json. Saves a full-page picture of each
 * view in $ONUS_PICTURES.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  check,
  fail,
  findLanding,
  type Kind,
  LANGS,
  openShot,
  picture,
  ROOT,
  WIDTHS,
} from "./harness.ts";

type Theme = "light" | "dark";
const tokens = JSON.parse(readFileSync(join(ROOT, "design/system/tokens.json"), "utf8"));
const hex = (h: string) => {
  const n = Number.parseInt(h.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};
const token = (name: string, theme: Theme): string =>
  hex(tokens.color.tokens.find((t: { name: string }) => t.name === name).value[theme] as string);

/** Every visible text node's element in `main`, with its contrast against what is behind it. */
const READ_TEXT = `(() => {
  const parse = (c) => { const m = c.match(/[\\d.]+/g) || []; return { r: +m[0], g: +m[1], b: +m[2], a: m[3] === undefined ? 1 : +m[3] }; };
  const behind = (el) => { for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c.a > 0.5) return c; } return parse(getComputedStyle(document.documentElement).backgroundColor); };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const out = [];
  const walk = document.createTreeWalker(document.querySelector("[data-shot]") || document.body, NodeFilter.SHOW_TEXT);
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

/** The best contrast against the paper among the strokes and fills of Breaker's drawing. */
const DRAWING = `(() => {
  const parse = (c) => { const m = c.match(/[\\d.]+/g) || []; return { r: +m[0], g: +m[1], b: +m[2] }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const svg = [...document.querySelectorAll('[data-shot] svg[data-mascot="breaker"]')].find((s) => s.checkVisibility());
  if (!svg) return -1;
  let paper = getComputedStyle(document.body).backgroundColor;
  if (paper === "rgba(0, 0, 0, 0)") paper = getComputedStyle(document.documentElement).backgroundColor;
  const p = lum(parse(paper));
  let best = 0;
  for (const el of svg.querySelectorAll("path, circle, ellipse, rect, polygon, polyline, line")) {
    const cs = getComputedStyle(el);
    for (const v of [cs.stroke, cs.fill]) {
      if (!v || v === "none" || v.startsWith("url") || v === "rgba(0, 0, 0, 0)") continue;
      const l = lum(parse(v)); const [hi, lo] = [l, p].sort((x, y) => y - x);
      best = Math.max(best, (hi + 0.05) / (lo + 0.05));
    }
  }
  return best;
})()`;

await check(async (site, browser) => {
  const found = await findLanding(site, browser);
  let pictures = 0;
  let views = 0;
  for (const theme of ["light", "dark"] as const) {
    const paper = token("paper", theme);
    const ink = token("ink", theme);
    for (const kind of ["success", "expired"] as Kind[]) {
      for (const lang of LANGS) {
        const shot = found[kind][lang];
        for (const [name, width] of Object.entries(WIDTHS)) {
          const where = `${kind} ${lang} (${shot}), ${theme}, ${width}px`;
          const context = await browser.newContext({
            colorScheme: theme,
            viewport: { width, height: 900 },
          });
          const page = await context.newPage();
          await openShot(page, site, shot, theme, lang);

          const bg = await page.evaluate(() => {
            const own = getComputedStyle(document.body).backgroundColor;
            return own === "rgba(0, 0, 0, 0)"
              ? getComputedStyle(document.documentElement).backgroundColor
              : own;
          });
          if (bg !== paper) fail(`${where}: the page is ${bg}, not ${theme} paper ${paper}`);

          const heads = (await page.evaluate(() =>
            [...document.querySelectorAll("[data-shot] :is(h1, h2, h3)")]
              .filter((h) => h.checkVisibility())
              .map((h) => [(h.textContent ?? "").trim().slice(0, 30), getComputedStyle(h).color]),
          )) as [string, string][];
          if (heads.length === 0) fail(`${where}: no heading to read`);
          for (const [text, c] of heads)
            if (c !== ink) fail(`${where}: heading "${text}" is ${c}, not ${theme} ink ${ink}`);

          const texts = (await page.evaluate(READ_TEXT)) as {
            text: string;
            ratio: number;
            large: boolean;
          }[];
          for (const t of texts)
            if (t.ratio < (t.large ? 3 : 4.5))
              fail(`${where}: "${t.text}" has contrast ${t.ratio.toFixed(2)}:1`);

          const drawn = (await page.evaluate(DRAWING)) as number;
          if (drawn < 0) fail(`${where}: Breaker is not drawn`);
          if (drawn < 3)
            fail(`${where}: Breaker's lines have contrast ${drawn.toFixed(2)}:1 with the paper`);

          const file = picture(`confirm-pages.${kind}.${lang}.${theme}.${name}.png`);
          if (file) {
            await page.screenshot({ path: file, fullPage: true });
            pictures++;
          }
          views++;
          await context.close();
        }
      }
    }
  }
  return `${views} views (success and expired, en/zh/ja, light and dark, 1440 and 390 px): theme paper, ink headings, all text readable, Breaker visible${pictures ? `; ${pictures} pictures saved` : ""}`;
});
