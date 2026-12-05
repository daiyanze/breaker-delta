// Criterion: No horizontal scrollbar.
// Renders /privacy and /terms in every language at 320, 390, 768, 1024,
// 1280 and 1440 px and checks that the page does not scroll sideways
// (scrollWidth <= clientWidth, and window.scrollX stays 0 after scrolling
// right) and that nothing in main reaches past the right edge (clipped).
import { inLang, LANGS, PAGES, run } from "./lib.mjs";

await run(async ({ open }) => {
  let pages = 0;
  for (const width of [320, 390, 768, 1024, 1280, 1440]) {
    for (const lang of LANGS) {
      for (const path of PAGES) {
        const at = inLang(path, lang);
        const where = `${at} at ${width}px`;
        const { page, context, status } = await open(at, { width, height: 900 });
        if (status !== 200) throw new Error(`${where} answered ${status}, not 200`);
        const r = await page.evaluate(() => {
          const s = document.scrollingElement;
          window.scrollTo(10_000, 0);
          const scrolled = window.scrollX;
          const edge = s.clientWidth;
          const main = document.querySelector("main");
          const over = main
            ? [...main.querySelectorAll("*")]
                .map((el) => ({ el, r: el.getBoundingClientRect() }))
                .filter(
                  ({ r }) => r.width > 1 && r.height > 1 && (r.right > edge + 1 || r.left < -1),
                )
                .map(
                  ({ el, r }) =>
                    `${el.tagName.toLowerCase()} ${Math.round(r.left)}..${Math.round(r.right)}`,
                )
            : [];
          return { scrollWidth: s.scrollWidth, clientWidth: edge, scrolled, over, hasMain: !!main };
        });
        await context.close();
        if (!r.hasMain) throw new Error(`${where} has no main`);
        if (r.scrollWidth > r.clientWidth || r.scrolled > 0)
          throw new Error(
            `${where} scrolls sideways: ${r.scrollWidth}px of content in ${r.clientWidth}px`,
          );
        if (r.over.length > 0)
          throw new Error(
            `${where}: content reaches past the edge: ${r.over.slice(0, 3).join(", ")}`,
          );
        pages++;
      }
    }
  }
  return `PASS: ${pages} renders of /privacy and /terms (en, zh, ja; 320 to 1440 px) have no horizontal scroll and nothing past the edge`;
});
