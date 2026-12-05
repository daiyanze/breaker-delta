/**
 * Check 2: the two landing states match the boards at desktop and phone
 * widths (boards 36 and 37, `Confirmed2.dc.html` and
 * `Confirmed2Mobile.dc.html`, and board 38, `Expired2.dc.html`), in
 * English, Chinese and Japanese, in Chromium at 1440 and 390 px.
 *
 * Each state is found in the catalog (harness.ts: Breaker's pose, a button,
 * a link to the front page; in English "You are in" with a "weekly" button,
 * "... link has expired" with a "send" button) and opened alone. Then:
 * - success: Breaker seen from the front, and a time when the first email
 *   arrives (08:00, 8 am, 8時, 8点);
 * - expired: Breaker perched on a post;
 * - at 1440 px Breaker stands in a rail with a heading beside him, on his
 *   right; at 390 px no heading is beside him and he is above the button;
 * - the largest heading is larger at 1440 px than at 390 px.
 * A person compares the pictures saved in $ONUS_PICTURES with the boards.
 * The site's masthead and footer around them come with the page (#81).
 */
import {
  type Box,
  check,
  fail,
  findLanding,
  type Kind,
  LANGS,
  openShot,
  type Page,
  POSE,
  picture,
  readShots,
  WIDTHS,
} from "./harness.ts";

const TIME = /\d{1,2}:\d{2}|\d{1,2}\s?(am|pm)\b|\d{1,2}\s?[点時]/i;

interface Layout {
  art: Box | null;
  headings: Box[];
  button: Box | null;
  size: number;
}

function layout(page: Page, pose: string): Promise<Layout> {
  return page.evaluate((pose) => {
    const root = document.querySelector("[data-shot]");
    const shown = (e: Element) => e.checkVisibility() && e.getBoundingClientRect().width > 0;
    const box = (e: Element | undefined) =>
      e ? (e.getBoundingClientRect().toJSON() as Box) : null;
    const art = [...(root?.querySelectorAll('svg[data-mascot="breaker"]') ?? [])].find(
      (s) => s.getAttribute("data-pose") === pose && shown(s),
    );
    const heads = [...(root?.querySelectorAll("h1, h2, h3") ?? [])].filter(shown);
    const button = [
      ...(root?.querySelectorAll('button, [role="button"], input[type="submit"]') ?? []),
    ].find(shown);
    return {
      art: box(art),
      headings: heads.map((h) => h.getBoundingClientRect().toJSON() as Box),
      button: box(button),
      size: Math.max(0, ...heads.map((h) => Number.parseFloat(getComputedStyle(h).fontSize))),
    };
  }, pose);
}

const besideRight = (art: Box, h: Box) =>
  h.x >= art.x + art.width - 1 && h.y < art.y + art.height && art.y < h.y + h.height;

await check(async (site, browser) => {
  const found = await findLanding(site, browser);
  let pictures = 0;
  let views = 0;
  for (const kind of ["success", "expired"] as Kind[]) {
    for (const lang of LANGS) {
      const shot = found[kind][lang];
      const sizes: Record<string, number> = {};
      for (const [name, width] of Object.entries(WIDTHS)) {
        const where = `${kind} ${lang} (${shot}) at ${width}px`;
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        await openShot(page, site, shot, "light", lang);
        const [s] = await readShots(page);
        if (!s?.poses.includes(POSE[kind]))
          fail(
            `${where}: Breaker is not drawn "${POSE[kind]}" (found ${JSON.stringify(s?.poses)})`,
          );
        if (kind === "success" && !TIME.test(s.text))
          fail(`${where}: no time when the first email arrives in "${s.text.slice(0, 200)}"`);

        const l = await layout(page, POSE[kind]);
        if (!l.art || !l.button || l.headings.length === 0)
          fail(`${where}: missing Breaker, a heading or the button`);
        const beside = l.headings.some((h) => besideRight(l.art as Box, h));
        if (name === "desktop" && !beside)
          fail(`${where}: no heading stands beside Breaker, on his right, as in the rail`);
        if (name === "phone") {
          if (beside) fail(`${where}: a heading still stands beside Breaker on a phone`);
          if (l.art.y + l.art.height > l.button.y + 1)
            fail(`${where}: Breaker is not above the button`);
        }
        sizes[name] = l.size;

        const file = picture(`confirm-pages.${kind}.${lang}.${name}.png`);
        if (file) {
          await page.screenshot({ path: file, fullPage: true });
          pictures++;
        }
        views++;
        await page.close();
      }
      if (!((sizes.desktop ?? 0) > (sizes.phone ?? 0)))
        fail(
          `${kind} ${lang}: the largest heading is ${sizes.desktop}px at 1440 and ${sizes.phone}px at 390`,
        );
    }
  }
  return `${views} views: success (Breaker front, first-email time) and expired (Breaker on a post) in en/zh/ja, rail beside the heading at 1440 px, stacked at 390 px, larger title on desktop${pictures ? `; ${pictures} pictures saved` : ""}`;
});
