/**
 * Check 9: the not-found page, in English and Chinese, keeps the masthead
 * and shows, in its content, one illustration (a named image, not reused
 * from another page: not the first run's sunrise) and exactly two ways out,
 * to the front page and to search in the page's language. Following each
 * one in Chromium lands on that page (status 200). Saves a picture of the
 * lifebuoy in $ONUS_PICTURES for a person to see it is one.
 */
import { check, fail, open, picture } from "./harness.ts";

const CASES = [
  { path: "/no-such-page", home: "/", search: "/search" },
  { path: "/zh/no-such-page", home: "/zh/", search: "/zh/search" },
];

await check(async (site, browser) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  // The first run's drawing, which the 404 may not reuse.
  await open(page, `${site.url}/?set=fresh`);
  const sunrise = await page.locator('main svg[role="img"]').first().getAttribute("viewBox");
  let shots = 0;
  for (const { path, home, search } of CASES) {
    const res = await open(page, site.url + path);
    if (res?.status() !== 404) fail(`${path}: status ${res?.status()}`);
    const main = page.locator("main");
    if ((await main.count()) === 0)
      fail(
        `${path}: no page content, just "${(await page.locator("body").innerText()).slice(0, 40)}"`,
      );
    const masthead = page.locator(`header a[href="${home}"]`).filter({ hasText: "Breaker Delta" });
    if ((await masthead.count()) === 0)
      fail(`${path}: no masthead with the site's name linking home`);
    const art = main.locator('svg[role="img"], img');
    if ((await art.count()) !== 1)
      fail(`${path}: ${await art.count()} illustrations, expected one`);
    const name =
      (await art.first().getAttribute("aria-label")) ??
      (await art.first().getAttribute("alt")) ??
      "";
    if (name.trim() === "") fail(`${path}: the illustration has no name for screen readers`);
    if (!(await art.first().isVisible())) fail(`${path}: the illustration is not visible`);
    if (sunrise !== null && (await art.first().getAttribute("viewBox")) === sunrise)
      fail(`${path}: reuses the first run's sunrise`);
    const ways = await main
      .locator("a[href]")
      .evaluateAll((as) => as.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
    if (ways.length !== 2)
      fail(`${path}: ${ways.length} links in the content, expected two ways out`);
    if (!ways.includes(home))
      fail(`${path}: no way out to the front page ${home} (has ${ways.join(", ")})`);
    if (!ways.includes(search))
      fail(`${path}: no way out to search ${search} (has ${ways.join(", ")})`);
    const file = picture(`not-found-lifebuoy${path.startsWith("/zh") ? ".zh" : ""}.png`);
    if (file) {
      await art.first().screenshot({ path: file });
      shots++;
    }
    for (const to of [home, search]) {
      await open(page, site.url + path);
      const [nav] = await Promise.all([
        page.waitForNavigation(),
        page.locator(`main a[href="${to}"]`).first().click(),
      ]);
      if (nav?.status() !== 200) fail(`${path}: following ${to} gives ${nav?.status()}`);
      if (new URL(page.url()).pathname !== to)
        fail(`${path}: following the way out lands on ${page.url()}`);
    }
  }
  return `the 404 page (en, zh) shows one named illustration and exactly two working ways out, front page and search${shots ? `; ${shots} pictures saved` : ""}`;
});
