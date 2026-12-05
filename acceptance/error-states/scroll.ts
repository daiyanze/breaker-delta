/**
 * Check 6: no error state scrolls sideways. Each state is first confirmed to
 * be the error state (so a bare text answer cannot pass), then measured in
 * Chromium at 320, 390, 768 and 1440 pixels, in English and Japanese: the
 * document is no wider than the window.
 */
import { check, fail, open, PARTIAL_CASES, WHOLE_PAGE_CASES, withFail } from "./harness.ts";

const WIDTHS = [320, 390, 768, 1440];

await check(async (site, browser) => {
  const states: { url: string; is: string }[] = [
    { url: "/no-such-page", is: "notFound" },
    { url: "/ja/no-such-page", is: "notFound" },
    { url: "/topic/no-such-wave", is: "notFound" },
    ...WHOLE_PAGE_CASES.map((c) => ({ url: withFail(c.path, c.fail), is: "retry" })),
    { url: withFail("/ja/", "edition"), is: "retry" },
    ...PARTIAL_CASES.map((c) => ({ url: withFail(c.path, c.fail), is: "page" })),
  ];
  let measured = 0;
  for (const width of WIDTHS) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    for (const { url, is } of states) {
      const res = await open(page, site.url + url);
      const main = page.locator("main");
      if ((await main.count()) === 0)
        fail(`${url}: not an error page, no content (status ${res?.status()})`);
      if (is === "notFound" && res?.status() !== 404)
        fail(`${url}: status ${res?.status()}, not the 404 page`);
      if (is === "retry") {
        const controls = await main.first().locator("a[href], button").count();
        if (controls !== 1)
          fail(
            `${url}: not the "did not load" state (${controls} controls in the content, expected the one retry)`,
          );
      }
      if (is === "page" && res?.status() !== 200)
        fail(`${url}: status ${res?.status()}, the rest of the page did not render`);
      const [doc, win] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        window.innerWidth,
      ]);
      if (doc > win) fail(`${url} at ${width}px: the page is ${doc}px wide and scrolls sideways`);
      measured++;
    }
    await page.close();
  }
  return `${measured} error-state views (${states.length} states x ${WIDTHS.join("/")} px, en and ja) are no wider than the window`;
});
