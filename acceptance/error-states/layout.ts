/**
 * Check 4: the layout of boards 20 and 21 at 1440 and 390 pixels, measured
 * in Chromium, with the design system's type where the board differs (the
 * EmptyState README: title in `display` italic, 38px, 32px on phones; text
 * 17px). Saves a full-page picture of each state at each width in
 * $ONUS_PICTURES for a person to compare with the boards.
 *
 * Board 21 (not found): the words above the two ways out;
 * the lifebuoy beside them on desktop, under them on a phone.
 * Board 20, "The page did not load": the masthead above, then title,
 * paragraph and the retry control stacked and left-aligned.
 */
import {
  check,
  fail,
  open,
  PARTIAL_CASES,
  picture,
  WHOLE_PAGE,
  WHOLE_PAGE_CASES,
  WIDTHS,
  withFail,
} from "./harness.ts";

type Box = { x: number; y: number; width: number; height: number };
const right = (b: Box) => b.x + b.width;
const bottom = (b: Box) => b.y + b.height;

await check(async (site, browser) => {
  let pictures = 0;
  for (const [name, width] of Object.entries(WIDTHS)) {
    const phone = name === "phone";
    const page = await browser.newPage({ viewport: { width, height: phone ? 844 : 900 } });
    const shoot = async (label: string) => {
      const file = picture(`${label}.${name}.png`);
      if (file) {
        await page.screenshot({ path: file, fullPage: true });
        pictures++;
      }
    };

    // Board 21.
    await open(page, `${site.url}/no-such-page`);
    const main = page.locator("main").first();
    if ((await page.locator("main").count()) === 0)
      fail(`${name}: the not-found page has no content`);
    const words = main.locator("h1, h2, p");
    const front = main.locator('a[href="/"]').first();
    const search = main.locator('a[href="/search"]').first();
    const art = main.locator('svg[role="img"]').first();
    if ((await words.count()) === 0) fail(`${name}: the not-found page says nothing`);
    for (const [what, el] of [
      ["front-page link", front],
      ["search link", search],
      ["illustration", art],
    ] as const) {
      if ((await el.count()) === 0 || !(await el.isVisible()))
        fail(`${name}: the not-found page has no visible ${what}`);
    }
    const said = (await words.evaluateAll((els) =>
      els.map((e) => e.getBoundingClientRect().toJSON()),
    )) as Box[];
    const [f, s, a] = (await Promise.all(
      [front, search, art].map((el) => el.boundingBox()),
    )) as Box[];
    const top = Math.min(...said.map((b) => b.y));
    const saidBottom = Math.max(...said.map(bottom));
    if (saidBottom > Math.min(f.y, s.y) + 1)
      fail(`${name}: the not-found words are not above the two ways out`);
    const text = {
      right: Math.max(...said.map(right), right(f), right(s)),
      top,
      bottom: Math.max(bottom(f), bottom(s)),
    };
    if (phone) {
      if (a.y < text.bottom - 1) fail(`phone: the lifebuoy is not under the text and links`);
    } else {
      if (a.x < text.right - 1)
        fail(
          `desktop: the lifebuoy is not beside the text (it starts at x=${Math.round(a.x)}, text ends at ${Math.round(text.right)})`,
        );
      if (a.y > text.bottom || bottom(a) < text.top)
        fail(`desktop: the lifebuoy is not level with the text`);
    }
    if (a.width < (phone ? 200 : 280))
      fail(`${name}: the lifebuoy is only ${Math.round(a.width)}px wide`);
    await shoot("not-found");

    // Board 20, the page did not load.
    for (const { path, fail: query } of WHOLE_PAGE_CASES) {
      const url = withFail(path, query);
      await open(page, site.url + url);
      const m = page.locator("main").first();
      if ((await page.locator("main").count()) === 0) fail(`${name} ${url}: no page content`);
      const header = page.locator("header").first();
      const title = m.getByText(WHOLE_PAGE.title, { exact: true });
      const body = m.getByText(WHOLE_PAGE.text, { exact: true });
      const retry = m
        .getByRole("button", { name: WHOLE_PAGE.retry })
        .or(m.getByRole("link", { name: WHOLE_PAGE.retry }))
        .first();
      for (const [what, el] of [
        ["masthead", header],
        ["title", title],
        ["paragraph", body],
        ["retry control", retry],
      ] as const) {
        if ((await el.count()) === 0 || !(await el.isVisible()))
          fail(`${name} ${url}: no visible ${what}`);
      }
      const [hd, t, b, r] = (await Promise.all(
        [header, title, body, retry].map((el) => el.boundingBox()),
      )) as Box[];
      if (!(bottom(hd) <= t.y + 1 && bottom(t) <= b.y + 1 && bottom(b) <= r.y + 1))
        fail(`${name} ${url}: masthead, title, paragraph and retry are not stacked in that order`);
      if (Math.abs(t.x - b.x) > 2 || Math.abs(b.x - r.x) > 2)
        fail(`${name} ${url}: title, paragraph and retry are not left-aligned`);
      const font = await title.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { size: cs.fontSize, style: cs.fontStyle, family: cs.fontFamily };
      });
      const want = phone ? "32px" : "38px";
      if (font.size !== want || font.style !== "italic" || !font.family.includes("Fraunces")) {
        fail(
          `${name} ${url}: title is ${font.size} ${font.style} ${font.family.split(",")[0]}, not the design system's ${want} italic display`,
        );
      }
      const textSize = await body.evaluate((el) => getComputedStyle(el).fontSize);
      if (textSize !== "17px") fail(`${name} ${url}: text is ${textSize}, not 17px`);
      await shoot(`did-not-load${path === "/" ? "-front" : path.replaceAll("/", "-")}`);
    }

    // Partial failure, for the eye: the front page with one section's read failing.
    for (const { path, fail: query } of PARTIAL_CASES) {
      const res = await open(page, site.url + withFail(path, query));
      if (res?.status() !== 200)
        fail(`${name} ${withFail(path, query)}: status ${res?.status()}, the page did not render`);
      await shoot(`partial-${query}`);
    }
    await page.close();
  }
  return `boards 20 and 21 layout holds at 1440 and 390 px (lifebuoy beside, then under; masthead, title 38/32px italic, text 17px, retry stacked)${pictures ? `; ${pictures} pictures saved` : ""}`;
});
