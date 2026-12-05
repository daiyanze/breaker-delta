// Criterion: On phones the small heading stacks above the text.
// Renders /privacy and /terms in every language at 390 and 320 px and checks
// every section: the heading ends above its first body text and shares its
// column (they overlap horizontally), and the heading is not beside it.
import { inLang, LANGS, PAGES, run, sections } from "./lib.mjs";

await run(async ({ open }) => {
  let count = 0;
  for (const width of [390, 320]) {
    for (const lang of LANGS) {
      for (const path of PAGES) {
        const where = `${inLang(path, lang)} at ${width}px`;
        const { page, context, status } = await open(inLang(path, lang), { width, height: 844 });
        if (status !== 200) throw new Error(`${where} answered ${status}, not 200`);
        const found = await sections(page);
        await context.close();
        if (found.length < 2)
          throw new Error(`${where} has ${found.length} section headings (h2) in main`);
        for (const s of found) {
          if (s.body.length === 0)
            throw new Error(`${where}: section "${s.heading}" has no body text`);
          const top = Math.min(...s.body.map((b) => b.rect.top));
          const left = Math.min(...s.body.map((b) => b.rect.left));
          const right = Math.max(...s.body.map((b) => b.rect.right));
          if (s.head.bottom > top + 1) {
            throw new Error(
              `${where}: heading "${s.heading}" (bottom ${Math.round(s.head.bottom)}) is not above its text (top ${Math.round(top)})`,
            );
          }
          if (s.head.left >= right || s.head.right <= left) {
            throw new Error(`${where}: heading "${s.heading}" is beside its text, not above it`);
          }
          if (s.head.left > left + 2 || left - s.head.left > 64) {
            throw new Error(
              `${where}: heading "${s.heading}" starts at ${Math.round(s.head.left)}px, its text at ${Math.round(left)}px`,
            );
          }
          count++;
        }
      }
    }
  }
  return `PASS: on phones (390 and 320 px) all ${count} section headings on /privacy and /terms in en, zh, ja sit above their text in the same column`;
});
