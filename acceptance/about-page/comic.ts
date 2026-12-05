/**
 * Check 2: on phones the comic stacks vertically.
 *
 * The comic is the about page's three panels (echo, wave, verdict), each a
 * drawing with a heading. At phone widths (360, 390, 430 px) each panel
 * starts below the one before, at the same left edge, and each takes most
 * of the content width. At 1440 px they stand side by side (the board), so
 * a page that stacks at every width does not pass for one that responds.
 * Saves a picture of the comic at 390 and 1440 px in $ONUS_PICTURES.
 */
import {
  ABOUT,
  type Box,
  bottom,
  check,
  comicPanels,
  fail,
  openAbout,
  picture,
} from "./harness.ts";

const PHONES = [360, 390, 430];

await check(async (site, browser) => {
  let pictures = 0;
  const clip = (ps: Box[]) => {
    const x = Math.min(...ps.map((p) => p.x));
    const y = Math.min(...ps.map((p) => p.y));
    return {
      x,
      y,
      width: Math.max(...ps.map((p) => p.x + p.width)) - x,
      height: Math.max(...ps.map(bottom)) - y,
    };
  };
  for (const width of [...PHONES, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await openAbout(page, site.url + ABOUT, `${width}px: `);
    const ps = await comicPanels(page);
    if (ps === null) fail(`${width}px: no comic of three panels, each a drawing with a heading`);
    const content = await page.evaluate(() => document.documentElement.clientWidth);
    if (width < 768) {
      for (let i = 1; i < 3; i++) {
        if (ps[i].y < bottom(ps[i - 1]) - 1)
          fail(
            `${width}px: panel ${i + 1} starts at y=${Math.round(ps[i].y)}, not below panel ${i} (ends ${Math.round(bottom(ps[i - 1]))})`,
          );
        if (Math.abs(ps[i].x - ps[0].x) > 2)
          fail(`${width}px: panel ${i + 1} is not at the same left edge as panel 1`);
      }
      for (const [i, p] of ps.entries())
        if (p.width < content * 0.7)
          fail(
            `${width}px: panel ${i + 1} is ${Math.round(p.width)}px wide, under 70% of ${content}px`,
          );
    } else {
      if (!(ps[0].x < ps[1].x && ps[1].x < ps[2].x) || ps.some((p) => Math.abs(p.y - ps[0].y) > 2))
        fail(`${width}px: the three panels are not side by side`);
    }
    if (width === 390 || width === 1440) {
      const file = picture(`comic.${width === 390 ? "phone" : "desktop"}.png`);
      if (file) {
        await page.screenshot({ path: file, fullPage: true, clip: clip(ps) });
        pictures++;
      }
    }
    await page.close();
  }
  return `the comic's three panels stack top to bottom at ${PHONES.join("/")} px and stand side by side at 1440 px${pictures ? `; ${pictures} pictures saved` : ""}`;
});
