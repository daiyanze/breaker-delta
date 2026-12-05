/**
 * Check 3: the about page matches boards 09 and 10 at desktop (1440 px) and
 * phone (390 px) widths, measured in Chromium.
 *
 * What both boards share, in order down the page: the title (an h1 in the
 * display face), the three-panel comic, "How tall is a wave?" (`#height`,
 * which the footer links to) with the four parts of wave height and a
 * decay chart drawn beside or under them, a section on independent
 * sources, "Who does what?" (`#who`, which the topic page links to) with
 * what the model wrote and what code decided as two groups, "Run your own"
 * (`#own`) with two ways to run it, and "Take the data" (`#open`) with
 * links. Section titles are in the display face. On desktop the two
 * groups of each pair stand side by side; on a phone they stack. Every
 * footer link into the about page lands on an element of it.
 * Saves a full-page picture at each width in $ONUS_PICTURES for a person
 * to compare with the boards.
 */
import {
  ABOUT,
  type Box,
  bottom,
  check,
  comicPanels,
  fail,
  openAbout,
  type Page,
  picture,
  sectionOf,
  WIDTHS,
} from "./harness.ts";

const box = async (page: Page, selector: string, where: string): Promise<Box> => {
  const el = page.locator(selector).first();
  if ((await el.count()) === 0 || !(await el.isVisible())) fail(`${where}: no visible ${selector}`);
  return (await el.boundingBox()) as Box;
};

/** Visible boxes of `selector` inside a section. */
const boxes = (page: Page, id: string, selector: string) =>
  sectionOf(page, id)
    .locator(selector)
    .evaluateAll((els) =>
      els
        .filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 0)
        .map((e) => e.getBoundingClientRect().toJSON()),
    ) as Promise<Box[]>;

/** Two groups: side by side on desktop, the second under the first on a phone. */
const pair = (name: string, phone: boolean, [a, b]: Box[], what: string) => {
  const beside = b.x >= a.x + a.width - 1 && b.y < bottom(a) && a.y < bottom(b);
  const under = b.y >= bottom(a) - 1;
  if (phone && !under) fail(`phone: ${what} do not stack`);
  if (!phone && !beside) fail(`${name}: ${what} are not side by side`);
};

await check(async (site, browser) => {
  let pictures = 0;
  for (const [name, width] of Object.entries(WIDTHS)) {
    const phone = name === "phone";
    const page = await browser.newPage({ viewport: { width, height: phone ? 844 : 900 } });
    await openAbout(page, site.url + ABOUT, `${name}: `);
    if ((await sectionOf(page, "who").count()) === 0) fail(`${name}: #who is not inside a section`);

    // Title in the display face.
    const h1 = await box(page, "main h1", name);
    const h1Font = await page
      .locator("main h1")
      .first()
      .evaluate((e) => getComputedStyle(e).fontFamily);
    if (!h1Font.includes("Fraunces"))
      fail(`${name}: the title is set in ${h1Font}, not the display face`);

    // Order down the page.
    const comic = await comicPanels(page);
    if (comic === null) fail(`${name}: no three-panel comic`);
    const ids = ["height", "who", "own", "open"];
    const at: Record<string, Box> = {};
    for (const id of ids) at[id] = await box(page, `main #${id}`, name);
    const comicBottom = Math.max(...comic.map(bottom));
    if (!(h1.y < comic[0].y)) fail(`${name}: the title is not above the comic`);
    if (!(comicBottom <= at.height.y))
      fail(`${name}: the comic is not above "How tall is a wave?"`);
    if (!(at.height.y < at.who.y && at.who.y < at.own.y && at.own.y < at.open.y))
      fail(`${name}: sections are not in the order height, who, own, open`);
    const between = await page.evaluate(
      ([top, end]) =>
        [...document.querySelectorAll("main h2")].filter((h) => {
          const y = h.getBoundingClientRect().y;
          return y > top && y < end && h.checkVisibility();
        }).length,
      [at.height.y + 1, at.who.y - 1],
    );
    if (between < 1) fail(`${name}: no section (h2) on independent sources between height and who`);

    // Section titles in the display face.
    const h2Fonts = await page
      .locator("main h2")
      .evaluateAll((hs) =>
        hs.filter((h) => h.checkVisibility()).map((h) => getComputedStyle(h).fontFamily),
      );
    if (h2Fonts.some((f) => !f.includes("Fraunces")))
      fail(`${name}: a section title is not in the display face`);

    // Wave height: four parts and a decay chart.
    // biome-ignore lint/performance/useDomNodeTextContent: the text a reader sees, not hidden text
    const heightText = (await sectionOf(page, "height").innerText()).toLowerCase();
    const parts = [/echo/, /source/, /attention|heat/, /fresh/].filter((r) => !r.test(heightText));
    if (parts.length > 0)
      fail(`${name}: "How tall is a wave?" does not name ${parts.map(String).join(", ")}`);
    const charts = await boxes(page, "height", 'svg[role="img"], img, canvas');
    if (charts.length === 0) fail(`${name}: "How tall is a wave?" has no decay chart`);
    if (charts[0].width < (phone ? 250 : 300))
      fail(`${name}: the decay chart is ${Math.round(charts[0].width)}px wide`);

    // Who does what: two groups.
    const lists = await boxes(page, "who", "ul, ol");
    if (lists.length < 2) fail(`${name}: "Who does what?" has ${lists.length} lists, not two`);
    pair(name, phone, lists, "the model's list and the code's list");

    // Run your own: two ways.
    const ways = await boxes(page, "own", "h3");
    if (ways.length < 2) fail(`${name}: "Run your own" has ${ways.length} ways (h3), not two`);
    if (phone) {
      if (ways[1].y < bottom(ways[0])) fail("phone: the two ways to run your own do not stack");
    } else if (!(ways[1].x > ways[0].x + 100 && Math.abs(ways[1].y - ways[0].y) < 4)) {
      fail(`${name}: the two ways to run your own are not side by side`);
    }

    // Take the data: links.
    const links = await boxes(page, "open", "a[href]");
    if (links.length < 3) fail(`${name}: "Take the data" has ${links.length} links`);

    // Footer links into this page land on it.
    const anchors = (await page
      .locator("footer a[href*='/about#']")
      .evaluateAll((as) =>
        as.map((a) => new URL((a as HTMLAnchorElement).href).hash.slice(1)),
      )) as string[];
    for (const id of anchors)
      if ((await page.locator(`main [id="${id}"]`).count()) === 0)
        fail(`${name}: the footer links to /about#${id}, which is not on the page`);

    const file = picture(`about.${name}.png`);
    if (file) {
      await page.screenshot({ path: file, fullPage: true });
      pictures++;
    }
    await page.close();
  }
  return `boards 09/10 layout holds at 1440 and 390 px: title, comic, height (4 parts + chart), independent, who (2 lists), own (2 ways), open (links) in order; pairs beside on desktop, stacked on phone${pictures ? `; ${pictures} pictures saved` : ""}`;
});
