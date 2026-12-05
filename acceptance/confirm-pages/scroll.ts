/**
 * Check 4: no horizontal scrollbar. The success and the expired state in
 * English, Chinese and Japanese (found in the catalog, harness.ts), and
 * every other state of their component(s), are opened alone and measured
 * in Chromium at 320, 360, 390, 768, 1024 and 1440 px, light and dark: the
 * document is no wider than the window and nothing in the state scrolls
 * sideways.
 */
import { check, fail, findLanding, type Lang, langOf, openShot } from "./harness.ts";

const WIDTHS = [320, 360, 390, 768, 1024, 1440];

await check(async (site, browser) => {
  const found = await findLanding(site, browser);
  const components = new Set(
    [...Object.values(found.success), ...Object.values(found.expired)].map((s) => s.split("/")[0]),
  );
  const shots = found.all
    .filter((s) => components.has(s.shot.split("/")[0]))
    .map((s) => ({ shot: s.shot, lang: (s.homes[0] ? langOf(s.homes[0]) : "en") as Lang }));
  let measured = 0;
  for (const theme of ["light", "dark"] as const) {
    for (const width of WIDTHS) {
      const context = await browser.newContext({
        colorScheme: theme,
        viewport: { width, height: 800 },
      });
      const page = await context.newPage();
      for (const { shot, lang } of shots) {
        await openShot(page, site, shot, theme, lang);
        const problem = await page.evaluate(() => {
          const doc = document.documentElement.scrollWidth;
          if (doc > window.innerWidth)
            return `the page is ${doc}px wide in a ${window.innerWidth}px window`;
          for (const el of document.querySelectorAll("[data-shot] *")) {
            const cs = getComputedStyle(el);
            if (!["auto", "scroll"].includes(cs.overflowX)) continue;
            if (el.scrollWidth > el.clientWidth + 1)
              return `<${el.tagName.toLowerCase()}> scrolls sideways (${el.scrollWidth} > ${el.clientWidth})`;
          }
          return null;
        });
        if (problem) fail(`${shot} ${theme} ${width}px: ${problem}`);
        measured++;
      }
      await context.close();
    }
  }
  return `${measured} views (${shots.length} states of ${[...components].join(", ")} x light/dark x ${WIDTHS.join("/")} px) have no horizontal scrollbar`;
});
