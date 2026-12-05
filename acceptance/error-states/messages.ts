/**
 * Check 1: when a page's data cannot be read, the reader sees board 20's
 * message for "The page did not load": what happened ("This page did not
 * load."), what to do (its second line) and the "Try again" control, read
 * from the rendered page in Chromium.
 */
import { check, fail, open, squash, WHOLE_PAGE, WHOLE_PAGE_CASES, withFail } from "./harness.ts";

await check(async (site, browser) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const { path, fail: query } of WHOLE_PAGE_CASES) {
    const url = withFail(path, query);
    await open(page, site.url + url);
    const main = page.locator("main").first();
    if ((await page.locator("main").count()) === 0) {
      const body = squash(await page.locator("body").innerText()).slice(0, 60);
      fail(`${url}: no page content, the reader sees only "${body}"`);
    }
    const text = squash(await main.innerText());
    if (!text.includes(WHOLE_PAGE.title)) {
      fail(`${url}: does not say "${WHOLE_PAGE.title}" (shows "${text.slice(0, 80)}")`);
    }
    if (!text.includes(WHOLE_PAGE.text)) fail(`${url}: does not say "${WHOLE_PAGE.text}"`);
    const retry = main
      .getByRole("button", { name: WHOLE_PAGE.retry })
      .or(main.getByRole("link", { name: WHOLE_PAGE.retry }));
    if ((await retry.count()) !== 1 || !(await retry.first().isVisible())) {
      fail(`${url}: no visible "${WHOLE_PAGE.retry}" control`);
    }
  }
  const paths = WHOLE_PAGE_CASES.map((c) => c.path).join(", ");
  return `a failed read on ${paths} shows board 20's "${WHOLE_PAGE.title}", its advice and one "${WHOLE_PAGE.retry}" control`;
});
