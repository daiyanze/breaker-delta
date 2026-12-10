/**
 * Check 2 (#493, ADR 0026 section 4): with the beat site down (its origin a
 * port nothing listens on), `/`, `/zh/` and `/ja/` still answer 200 well
 * within the board reader's 3-second timeout plus rendering, and the beat
 * card stands without its figures and waves; every other section is there.
 */
import { check, fail, open, PAGES, picture, WIDTHS } from "./harness.ts";

await check(async (site, browser) => {
  let shots = 0;
  for (const { path, lang } of PAGES) {
    const page = await browser.newPage({ viewport: { width: WIDTHS.desktop, height: 900 } });
    const started = performance.now();
    const res = await open(page, site.url + path);
    const took = Math.round(performance.now() - started);
    if (res?.status() !== 200) fail(`${lang}: status ${res?.status()} with the beat site down`);
    if (took > 6000) fail(`${lang}: took ${took} ms with the beat site down`);
    const seen = await page.evaluate(() => ({
      card: document.querySelectorAll(".BeatCard").length,
      figures: document.querySelectorAll(".BeatCard-figures").length,
      board: document.querySelectorAll(".BeatCard-board").length,
      sections: ["beats", "how", "record", "run"].filter((id) => document.getElementById(id))
        .length,
      footer: document.querySelectorAll("footer.Footer").length,
    }));
    if (seen.card !== 1) fail(`${lang}: no beat card`);
    if (seen.figures + seen.board !== 0) fail(`${lang}: figures or waves shown with no board`);
    if (seen.sections !== 4 || seen.footer !== 1)
      fail(`${lang}: a section or the footer is missing`);
    const file = picture(`down.${lang}.png`);
    if (file) {
      await page.locator("#beats").screenshot({ path: file });
      shots++;
    }
    await page.close();
  }
  return `beat site down: /, /zh/, /ja/ answer 200, the beat card without figures or waves, the four sections and the footer there; ${shots} pictures saved`;
}, "down");
