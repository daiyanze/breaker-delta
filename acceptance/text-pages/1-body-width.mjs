// Criterion: Body lines are at most 36em wide.
// Renders /privacy and /terms in every language at 1440 and 1024 px in
// Chromium and measures each body paragraph and list item of each section:
// its box (the longest a line can be) is at most 36 times its font size.
import { inLang, LANGS, PAGES, run, sections } from "./lib.mjs";

await run(async ({ open }) => {
  let measured = 0;
  let widest = 0;
  for (const width of [1440, 1024]) {
    for (const lang of LANGS) {
      for (const path of PAGES) {
        const where = `${inLang(path, lang)} at ${width}px`;
        const { page, context, status } = await open(inLang(path, lang), { width });
        if (status !== 200) throw new Error(`${where} answered ${status}, not 200`);
        const found = await sections(page);
        await context.close();
        if (found.length < 2)
          throw new Error(`${where} has ${found.length} section headings (h2) in main`);
        for (const s of found) {
          if (s.body.length === 0)
            throw new Error(`${where}: section "${s.heading}" has no body text`);
          for (const b of s.body) {
            const ems = b.rect.width / b.fontSize;
            widest = Math.max(widest, ems);
            measured++;
            if (b.rect.width > 36 * b.fontSize + 1) {
              throw new Error(
                `${where}: body text "${b.text}" is ${ems.toFixed(1)}em wide (${Math.round(b.rect.width)}px at ${b.fontSize}px), over 36em`,
              );
            }
          }
        }
      }
    }
  }
  return `PASS: ${measured} body blocks on /privacy and /terms in en, zh, ja at 1440 and 1024 px are at most 36em wide (widest ${widest.toFixed(1)}em)`;
});
