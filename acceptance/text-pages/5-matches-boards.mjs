// Criterion: Matches the boards at desktop and phone widths.
// Boards 41-43 (Privacy2, Privacy2Mobile, Terms2) and PageHero: a large
// title with a one-sentence summary beside it on desktop (below it on
// phones, at most 30em wide, in a larger size than the date line), a line
// with the date updated, then sections with a small heading in a left
// column and the body to its right on desktop, stacked on phones. Both
// pages use the same template. A person judges the rest by sight: full-page
// pictures of both pages at 1440 and 390 px are saved in $ONUS_PICTURES.
import { join } from "node:path";
import { inLang, LANGS, PAGES, picturesDir, run, sections, WIDTHS } from "./lib.mjs";

async function hero(page) {
  return page.evaluate(() => {
    const main = document.querySelector("main");
    const h1 = main?.querySelector("h1");
    const firstH2 = main?.querySelector("h2");
    if (!main || !h1) return null;
    const before = [...main.querySelectorAll("p, time")].filter(
      (el) =>
        !(firstH2 && firstH2.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        el.textContent.trim() !== "" &&
        !(el.tagName === "TIME" && el.closest("p")),
    );
    const info = (el) => ({
      text: el.innerText.trim(),
      rect: el.getBoundingClientRect().toJSON(),
      fontSize: parseFloat(getComputedStyle(el).fontSize),
      hasTime: el.tagName === "TIME" || el.querySelector("time") !== null,
    });
    return { h1: info(h1), after: before.map(info) };
  });
}

await run(async ({ open }) => {
  const dir = picturesDir();
  const saved = [];
  for (const [name, width] of Object.entries(WIDTHS)) {
    for (const lang of LANGS) {
      for (const path of PAGES) {
        const at = inLang(path, lang);
        const where = `${at} at ${width}px`;
        const { page, context, status } = await open(at, {
          width,
          height: name === "phone" ? 844 : 900,
        });
        if (status !== 200) throw new Error(`${where} answered ${status}, not 200`);
        const h = await hero(page);
        const found = await sections(page);
        if (dir && lang === "en") {
          const file = join(dir, `text-pages-${path.slice(1)}-${name}.png`);
          await page.screenshot({ path: file, fullPage: true });
          saved.push(file);
        }
        await context.close();

        if (!h) throw new Error(`${where} has no title (h1 in main)`);
        const min = name === "desktop" ? 56 : 40;
        if (h.h1.fontSize < min)
          throw new Error(`${where}: title is ${h.h1.fontSize}px, not large (>= ${min}px)`);
        if (h.after.length < 2)
          throw new Error(
            `${where}: the title is not followed by a summary and a date line before the first section`,
          );
        const [summary, ...rest] = h.after;
        const date = rest.find((b) => b.hasTime || /\b20\d\d\b|20\d\d\s*年/.test(b.text));
        if (!date)
          throw new Error(`${where}: no date updated line between the title and the first section`);
        if (!(summary.fontSize > date.fontSize))
          throw new Error(
            `${where}: the summary (${summary.fontSize}px) is not larger than the date line (${date.fontSize}px)`,
          );
        if (summary.rect.width > 30 * summary.fontSize + 1)
          throw new Error(`${where}: the summary is wider than 30em`);
        if (name === "desktop") {
          if (!(summary.rect.left > h.h1.rect.left + 100 && summary.rect.top < h.h1.rect.bottom))
            throw new Error(`${where}: the summary is not beside the title`);
        } else if (summary.rect.top < h.h1.rect.bottom - 1) {
          throw new Error(`${where}: the summary is not below the title`);
        }
        if (date.rect.top < h.h1.rect.bottom - 1)
          throw new Error(`${where}: the date line is not below the title`);

        if (found.length < 2) throw new Error(`${where} has ${found.length} section headings`);
        for (const s of found) {
          if (s.body.length === 0)
            throw new Error(`${where}: section "${s.heading}" has no body text`);
          if (s.headSize > h.h1.fontSize / 1.5)
            throw new Error(
              `${where}: heading "${s.heading}" (${s.headSize}px) is not small next to the title (${h.h1.fontSize}px)`,
            );
          if (s.head.top < date.rect.bottom)
            throw new Error(`${where}: section "${s.heading}" starts above the date line`);
          const top = Math.min(...s.body.map((b) => b.rect.top));
          const bottom = Math.max(...s.body.map((b) => b.rect.bottom));
          const left = Math.min(...s.body.map((b) => b.rect.left));
          if (name === "desktop") {
            if (s.head.right > left + 1)
              throw new Error(
                `${where}: heading "${s.heading}" is not in a column left of its text`,
              );
            if (!(s.head.top < bottom && s.head.bottom > top))
              throw new Error(`${where}: heading "${s.heading}" is not level with its text`);
          } else if (s.head.bottom > top + 1) {
            throw new Error(`${where}: heading "${s.heading}" is not above its text`);
          }
        }
      }
    }
  }
  const pics = dir
    ? `; pictures: ${saved.join(", ")}`
    : "; ONUS_PICTURES not set, no pictures saved";
  return `PASS: /privacy and /terms in en, zh, ja follow the boards' template at 1440 and 390 px (title, summary, date, heading column beside text, stacked on phones)${pics}`;
});
