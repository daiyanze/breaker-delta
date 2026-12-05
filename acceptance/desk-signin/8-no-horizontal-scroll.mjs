// Criterion: "No horizontal scrollbar."
//
// Real surface: `bun run local` with each sign-in method, the sign-in page
// in a browser in English, Chinese and Japanese, in every state of board 45
// (password form, wrong, paused; this machine; another address; Access;
// proxy; not on the list), at 320, 390, 768, 1024 and 1440 pixels wide:
// the page is no wider than the window, so nothing scrolls sideways. Each
// state must be the one the board draws first, so a page without it does
// not pass.
import { eachState, LANGS } from "./signin.mjs";

const WIDTHS = [320, 390, 768, 1024, 1440];

const problems = await eachState({ langs: LANGS }, async (page) => {
  const out = [];
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(50);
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
      out.push(`at ${width}px the page is ${over.scroll}px wide in a ${over.client}px window`);
    }
  }
  return out;
});

if (problems.length > 0) {
  console.error(`FAIL: the sign-in page scrolls sideways:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(
  "PASS: every state of the sign-in page, in en, zh and ja, at 320, 390, 768, 1024 and 1440 pixels, never scrolls sideways",
);
