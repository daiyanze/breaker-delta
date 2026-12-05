/**
 * Check 5: no horizontal scrollbar on the about page. Each view is first
 * confirmed to be the about page (status 200, the "Who does what" section
 * shown), then measured in Chromium at 320, 360, 390, 768, 1024 and 1440 px,
 * in English, Chinese and Japanese, light and dark: the document is no
 * wider than the window and no element in the content scrolls sideways.
 */
import { ABOUT, check, fail, openAbout } from "./harness.ts";

const WIDTHS = [320, 360, 390, 768, 1024, 1440];
const PATHS = [ABOUT, `/zh${ABOUT}`, `/ja${ABOUT}`];

await check(async (site, browser) => {
  let measured = 0;
  for (const theme of ["light", "dark"] as const) {
    for (const width of WIDTHS) {
      const context = await browser.newContext({
        colorScheme: theme,
        viewport: { width, height: 800 },
      });
      const page = await context.newPage();
      for (const path of PATHS) {
        await openAbout(page, site.url + path, `${theme} ${width}px: `);
        const found = await page.evaluate(() => {
          const doc = document.documentElement.scrollWidth;
          if (doc > window.innerWidth)
            return `the page is ${doc}px wide in a ${window.innerWidth}px window`;
          for (const el of document.querySelectorAll("main *")) {
            const cs = getComputedStyle(el);
            if (!["auto", "scroll"].includes(cs.overflowX)) continue;
            if (el.scrollWidth > el.clientWidth + 1)
              return `<${el.tagName.toLowerCase()}> scrolls sideways (${el.scrollWidth} > ${el.clientWidth})`;
          }
          return null;
        });
        if (found) fail(`${path} ${theme} ${width}px: ${found}`);
        measured++;
      }
      await context.close();
    }
  }
  return `${measured} views of the about page (en/zh/ja x light/dark x ${WIDTHS.join("/")} px) have no horizontal scrollbar`;
});
