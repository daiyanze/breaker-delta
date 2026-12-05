/**
 * Check 2: unknown URLs answer HTTP 404, and what comes with the 404 is the
 * readers' not-found page (an HTML page whose content offers the front page
 * and search), not a bare "not found". Also with no query layer configured.
 */
import { check, fail, open, serve } from "./harness.ts";

const UNKNOWN = [
  "/no-such-page",
  "/topic/no-such-wave",
  "/sources/no-such-group",
  "/edition/20990101T0000",
  "/zh/no-such-page",
  "/ja/topic/no-such-wave",
  "/search/no/such/page",
];

await check(async (site, browser) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const path of UNKNOWN) {
    const res = await open(page, site.url + path);
    if (res === null) fail(`${path}: no response`);
    if (res.status() !== 404) fail(`${path}: status ${res.status()}, not 404`);
    const type = res.headers()["content-type"] ?? "";
    if (!type.startsWith("text/html"))
      fail(`${path}: 404 is "${type || "no type"}", not an HTML page`);
    const main = page.locator("main");
    if ((await main.count()) === 0) fail(`${path}: the 404 has no page content`);
    const hrefs = await main
      .first()
      .locator("a[href]")
      .evaluateAll((links) => links.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
    if (!hrefs.some((h) => /^\/((zh|ja)\/)?$/.test(h)))
      fail(`${path}: the 404 page offers no way to the front page`);
    if (!hrefs.some((h) => /^\/((zh|ja)\/)?search$/.test(h)))
      fail(`${path}: the 404 page offers no way to search`);
  }
  // With no query layer (a fresh deploy) an unknown URL is still a 404.
  const bare = serve(() => null);
  try {
    const res = await fetch(`${bare.url}/no-such-page`);
    if (res.status !== 404) fail(`no query layer: /no-such-page is ${res.status}, not 404`);
  } finally {
    await bare.stop();
  }
  return `${UNKNOWN.length} unknown URLs answer 404 with the HTML not-found page (front page and search in it); without a query layer too`;
});
