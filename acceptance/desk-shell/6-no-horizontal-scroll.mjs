// Criterion: "No horizontal scrollbar."
//
// Real surface: `bun run local`, the desk in a browser. In English, Chinese
// and Japanese (switched in the page), at 320, 390, 768, 1024 and 1440
// pixels wide, on each of the five tabs, the page is no wider than the
// window: nothing can be scrolled sideways. The desk's frame (top bar and
// five tabs) must be there first, so a page without it does not pass.
import { browser, LANGS, openDesk, shellProblems, switchLanguage, tabs } from "./desk.mjs";
import { launch } from "./launch.mjs";

const WIDTHS = [320, 390, 768, 1024, 1440];
const failures = [];
const site = await launch("local");
const b = await browser();
try {
  const { context, page } = await openDesk(b, site);
  let from = "en";
  outer: for (const lang of LANGS) {
    if (lang !== from) {
      try {
        await switchLanguage(page, from, lang);
      } catch (err) {
        failures.push(`${lang}: ${err.message.split("\n")[0]}`);
        break;
      }
      from = lang;
    }
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const shell = await shellProblems(page, lang);
      if (shell.length > 0) {
        failures.push(...shell.map((p) => `${lang} at ${width}px: ${p}`));
        break outer;
      }
      for (let i = 0; i < 5; i++) {
        const tab = (await tabs(page))[i];
        await tab.locator.click();
        await page.waitForTimeout(100);
        const over = await page.evaluate(() => {
          const d = document.documentElement;
          window.scrollTo(10000, window.scrollY);
          const scrolled = window.scrollX;
          window.scrollTo(0, window.scrollY);
          return {
            scroll: Math.max(d.scrollWidth, document.body.scrollWidth),
            client: d.clientWidth,
            scrolled,
          };
        });
        if (over.scroll > over.client || over.scrolled > 0) {
          failures.push(
            `${lang} at ${width}px, ${tab.name}: the page is ${over.scroll}px wide in a ${over.client}px window`,
          );
        }
      }
    }
  }
  await context.close();
} finally {
  await b.close();
  await site.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: the desk scrolls sideways:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  "PASS: the desk's five tabs, in en, zh and ja, at 320, 390, 768, 1024 and 1440 pixels, never scroll sideways",
);
