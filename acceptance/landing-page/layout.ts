/**
 * Check 3 (#493): the page's parts in the boards' order and arrangement
 * (`design/landing/Landing{En,Zh,Ja}.dc.html`): the compact masthead in a
 * header before `<main>` with its four section links and the language and
 * theme tools; in `<main>` the first screen, then Beats, How a wave forms,
 * Were we right?, Run your own; then the footer. At 1440 px the first
 * screen's copy and picture sit side by side (the picture starts at the
 * copy's right edge) and the beat card's two columns too; at 390 px both
 * stack (the second starts at the first's bottom edge). A layout that is
 * neither, such as a column squeezed beside another, fails. Every section link leads to its section.
 */
import { check, fail, open, PAGES, picture, WIDTHS } from "./harness.ts";

await check(async (site, browser) => {
  let shots = 0;
  for (const { path, lang } of PAGES) {
    for (const [name, width] of Object.entries(WIDTHS)) {
      const where = `${lang} ${width}px: `;
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await open(page, site.url + path);
      const seen = await page.evaluate(() => {
        const top = (s: string) => document.querySelector(s)?.getBoundingClientRect().top ?? -1;
        const box = (s: string) => document.querySelector(s)?.getBoundingClientRect();
        const header = document.querySelector("body > header.page");
        const main = document.querySelector("main#main");
        const order = [".LandingHero", "#beats", "#how", "#record", "#run", "footer.Footer"].map(
          top,
        );
        const copy = box(".LandingHero-copy");
        const art = box(".LandingHero-art");
        const info = box(".BeatCard-info");
        const waves = box(".BeatCard-board");
        const links = [...document.querySelectorAll(".Masthead-link")].map((a) =>
          a.getAttribute("href"),
        );
        // Side by side: the second starts at or after the first's right edge.
        // Stacked: the second starts at or below the first's bottom edge.
        // Anything else (squeezed beside, or overlapping) is neither.
        const arrangement = (a?: DOMRect, b?: DOMRect) =>
          !a || !b
            ? "missing"
            : b.left >= a.right - 1 && b.top < a.bottom
              ? "beside"
              : b.top >= a.bottom - 1
                ? "stacked"
                : "neither";
        return {
          headerBeforeMain:
            !!header &&
            !!main &&
            !!(header.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING),
          tools:
            !!header?.querySelector(".LanguageMenu") && !!header?.querySelector(".ThemeSwitch"),
          order,
          links,
          hero: arrangement(copy, art),
          card: arrangement(info, waves),
        };
      });
      if (!seen.headerBeforeMain) fail(`${where}the masthead is not a header before <main>`);
      if (!seen.tools) fail(`${where}no language menu or theme switch in the masthead`);
      if (seen.order.some((t) => t < 0))
        fail(`${where}a part is missing: ${seen.order.join(", ")}`);
      if (seen.order.some((t, i) => i > 0 && t <= (seen.order[i - 1] ?? 0)))
        fail(`${where}the parts are out of the boards' order: ${seen.order.join(", ")}`);
      const wantLinks = ["#beats", "#how", "#record", "#run"];
      if (JSON.stringify(seen.links) !== JSON.stringify(wantLinks))
        fail(`${where}section links ${seen.links.join(" ")}`);
      const want = width === WIDTHS.desktop ? "beside" : "stacked";
      if (seen.hero !== want) fail(`${where}first screen ${seen.hero}, not ${want}`);
      if (seen.card !== want) fail(`${where}beat card ${seen.card}, not ${want}`);
      const file = picture(`layout.${lang}.${name}.png`);
      if (file && lang === "en") {
        await page.screenshot({ path: file, fullPage: true });
        shots++;
      }
      await page.close();
    }
  }
  return `masthead header before <main> with the tools; first screen, Beats, How, Record, Run, footer in the boards' order; four section links; side by side at 1440 px, stacked at 390 px, in 3 languages; ${shots} pictures saved`;
});
