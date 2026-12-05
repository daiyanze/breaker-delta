/**
 * Check 8: when a page's own read fails (front page, topic page, sources,
 * and the front page in Japanese), the reader gets the masthead (the site's
 * name linking to the front page, above the content), and in the content
 * nothing but one paragraph and one retry control: no bands, no other
 * links. The retry control loads the same page again. Read in Chromium.
 */
import { check, fail, open, squash, WHOLE_PAGE_CASES, withFail } from "./harness.ts";

const CASES = [...WHOLE_PAGE_CASES, { path: "/ja/", fail: "edition" }];

await check(async (site, browser) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const { path, fail: query } of CASES) {
    const url = withFail(path, query);
    await open(page, site.url + url);
    const main = page.locator("main");
    if ((await main.count()) !== 1)
      fail(`${url}: ${await main.count()} content areas, the page did not render`);
    // The masthead: the site's name, linking home, above the content.
    const home = page.locator("header a[href]").filter({ hasText: "Breaker Delta" }).first();
    if ((await home.count()) === 0 || !(await home.isVisible()))
      fail(`${url}: the masthead is gone`);
    const homePath = new URL(await home.evaluate((a) => (a as HTMLAnchorElement).href)).pathname;
    if (!/^\/((zh|ja)\/)?$/.test(homePath))
      fail(`${url}: the masthead's name links to ${homePath}, not the front page`);
    // One paragraph and one retry control, nothing else.
    const paragraphs = main.locator("p");
    if ((await paragraphs.count()) !== 1)
      fail(`${url}: ${await paragraphs.count()} paragraphs in the content, expected one`);
    const controls = main.locator("a[href], button, input, select, textarea");
    if ((await controls.count()) !== 1)
      fail(`${url}: ${await controls.count()} controls in the content, expected the one retry`);
    if ((await main.locator("section section, [class*='Band']").count()) > 0)
      fail(`${url}: the content still has sections`);
    const para = squash(await paragraphs.first().innerText());
    const label = squash(await controls.first().innerText());
    const heads = await main
      .locator("h1, h2, h3")
      .evaluateAll((hs) => hs.map((h) => (h as HTMLElement).innerText));
    if (heads.length > 1) fail(`${url}: ${heads.length} headings in the content`);
    const rest = squash(await main.innerText())
      .replace(para, "")
      .replace(label, "")
      .replace(squash(heads[0] ?? ""), "")
      .trim();
    if (rest !== "")
      fail(`${url}: the content holds more than the message and the retry: "${rest.slice(0, 60)}"`);
    // Retry loads this page again.
    const target = new URL(site.url + url);
    const [request] = await Promise.all([
      page.waitForRequest(
        (r) => r.isNavigationRequest() && new URL(r.url()).pathname === target.pathname,
        { timeout: 5000 },
      ),
      controls.first().click(),
    ]).catch(() => fail(`${url}: "${label}" does not load the page again`));
    if (new URL(request.url()).pathname !== target.pathname) fail(`${url}: retry goes elsewhere`);
  }
  return `a failed page (${CASES.map((c) => c.path).join(", ")}) keeps the masthead and shows one paragraph and one retry control that reloads the page`;
});
