/**
 * Check 1 (#493): `/`, `/zh/` and `/ja/` in light and dark, wide and narrow.
 * Each answers 200 in its language, takes the theme's ground and ink from
 * `design/system/tokens.json` (`paper`, `ink`), scrolls no wider than the
 * window, logs no console error, and shows the beat card's live figures,
 * read from the local beat site over HTTP. A picture of each of the 12.
 */
import { join } from "node:path";
import { check, fail, open, PAGES, picture, ROOT, THEMES, WIDTHS } from "./harness.ts";

const tokens = await Bun.file(join(ROOT, "design/system/tokens.json")).json();
const color = (name: string, theme: string): string =>
  tokens.color.tokens.find((t: { name: string }) => t.name === name).value[theme];
const rgb = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

await check(async (site, browser) => {
  let shots = 0;
  for (const { path, lang } of PAGES) {
    for (const theme of THEMES) {
      for (const [name, width] of Object.entries(WIDTHS)) {
        const where = `${lang} ${theme} ${width}px: `;
        const page = await browser.newPage({
          viewport: { width, height: 900 },
          colorScheme: theme,
        });
        const errors: string[] = [];
        page.on("console", (m) => {
          if (m.type() === "error") errors.push(m.text());
        });
        const res = await open(page, site.url + path);
        if (res?.status() !== 200) fail(`${where}status ${res?.status()}`);
        const seen = await page.evaluate(() => ({
          lang: document.documentElement.lang,
          ground: getComputedStyle(document.documentElement).backgroundColor,
          ink: getComputedStyle(document.querySelector("h1") as Element).color,
          scroll: document.documentElement.scrollWidth,
          figures: document.querySelectorAll(".BeatCard-figure").length,
        }));
        if (seen.lang !== lang) fail(`${where}lang ${seen.lang}`);
        if (seen.ground !== rgb(color("paper", theme)))
          fail(`${where}ground ${seen.ground}, not paper`);
        if (seen.ink !== rgb(color("ink", theme))) fail(`${where}title ${seen.ink}, not ink`);
        if (seen.scroll > width) fail(`${where}scrolls sideways (${seen.scroll}px)`);
        if (seen.figures !== 3)
          fail(`${where}${seen.figures} live figures on the beat card, not 3`);
        if (errors.length > 0) fail(`${where}console error: ${errors[0]}`);
        const file = picture(`landing.${lang}.${theme}.${name}.png`);
        if (file) {
          await page.screenshot({ path: file, fullPage: true });
          shots++;
        }
        await page.close();
      }
    }
  }
  return `3 languages × 2 themes × 2 widths: 200 in each language, paper ground and ink title of each theme, no sideways scroll, no console error, 3 live figures from the local beat site's board; ${shots} pictures saved`;
});
