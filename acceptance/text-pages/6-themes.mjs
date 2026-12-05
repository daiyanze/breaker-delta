// Criterion: Correct in light and dark themes.
// Renders /privacy and /terms in every language with the system set to
// light and to dark, and with a stored choice (localStorage "bd-theme")
// that overrides the system. In each, the title, summary, date line,
// section headings and body text sit on the theme's `paper` colour from
// design/system/tokens.json, are coloured `ink` or `ink-2` of that theme,
// and contrast with it at 4.5:1 or more. Pictures of the dark theme at
// desktop and phone width are saved in $ONUS_PICTURES.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { inLang, LANGS, PAGES, picturesDir, ROOT, run } from "./lib.mjs";

const tokens = JSON.parse(readFileSync(join(ROOT, "design/system/tokens.json"), "utf8")).color
  .tokens;
const token = (name) => tokens.find((t) => t.name === name).value;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const COLORS = Object.fromEntries(
  ["light", "dark"].map((theme) => [
    theme,
    {
      paper: hex(token("paper")[theme]),
      ink: [hex(token("ink")[theme]), hex(token("ink-2")[theme])],
    },
  ]),
);
const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 2);
function luminance([r, g, b]) {
  const f = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

const CASES = [
  { system: "light", stored: null, theme: "light" },
  { system: "dark", stored: null, theme: "dark" },
  { system: "light", stored: "dark", theme: "dark" },
  { system: "dark", stored: "light", theme: "light" },
];

async function colours(page) {
  return page.evaluate(() => {
    const rgb = (s) => (s.match(/[\d.]+/g) ?? []).map(Number);
    const bg = (el) => {
      for (let e = el; e; e = e.parentElement) {
        const c = rgb(getComputedStyle(e).backgroundColor);
        if (c.length >= 3 && (c.length < 4 || c[3] > 0.5)) return c.slice(0, 3);
      }
      return [255, 255, 255];
    };
    const main = document.querySelector("main");
    if (!main) return [];
    return [...main.querySelectorAll("h1, h2, p, li")]
      .filter((el) => el.innerText.trim() !== "" && el.getBoundingClientRect().width > 0)
      .map((el) => ({
        what: `${el.tagName.toLowerCase()} "${el.innerText.trim().slice(0, 40)}"`,
        color: rgb(getComputedStyle(el).color).slice(0, 3),
        bg: bg(el),
      }));
  });
}

await run(async ({ open }) => {
  const dir = picturesDir();
  const saved = [];
  let checked = 0;
  for (const c of CASES) {
    for (const lang of LANGS) {
      for (const path of PAGES) {
        for (const [name, width] of [
          ["desktop", 1440],
          ["phone", 390],
        ]) {
          if (name === "phone" && lang !== "en") continue;
          const at = inLang(path, lang);
          const where = `${at} at ${width}px, system ${c.system}${c.stored ? `, stored ${c.stored}` : ""}`;
          const { page, context, status } = await open(at, { width, scheme: c.system });
          if (status !== 200) throw new Error(`${where} answered ${status}, not 200`);
          if (c.stored) {
            await page.evaluate((v) => localStorage.setItem("bd-theme", v), c.stored);
            await page.reload({ waitUntil: "networkidle" });
          }
          const items = await colours(page);
          if (dir && lang === "en" && c.system === "dark" && !c.stored) {
            const file = join(dir, `text-pages-${path.slice(1)}-${name}-dark.png`);
            await page.screenshot({ path: file, fullPage: true });
            saved.push(file);
          }
          await context.close();
          if (items.length < 4) throw new Error(`${where}: no text page content in main`);
          const want = COLORS[c.theme];
          for (const it of items) {
            if (!same(it.bg, want.paper))
              throw new Error(
                `${where}: ${it.what} sits on rgb(${it.bg}), not the ${c.theme} paper colour`,
              );
            if (!want.ink.some((k) => same(it.color, k)))
              throw new Error(
                `${where}: ${it.what} is rgb(${it.color}), not ${c.theme} ink or ink-2`,
              );
            if (contrast(it.color, it.bg) < 4.5)
              throw new Error(`${where}: ${it.what} contrast is under 4.5:1`);
            checked++;
          }
        }
      }
    }
  }
  const pics = dir
    ? `; pictures: ${saved.join(", ")}`
    : "; ONUS_PICTURES not set, no pictures saved";
  return `PASS: ${checked} text blocks on /privacy and /terms use the theme's paper and ink tokens with 4.5:1 contrast in light and dark, by system setting and by stored choice${pics}`;
});
