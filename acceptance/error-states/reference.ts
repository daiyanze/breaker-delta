/**
 * Check 3: board 20 (the reference sheet "When things go wrong.") is not a
 * page: none of its likely addresses answers anything but 404, no page the
 * site links to shows it, and its message shows only where the failure
 * happens (a failed read on the front page shows it, without the sheet's
 * other sections around it).
 */
import { check, fail, open, squash, WHOLE_PAGE, withFail } from "./harness.ts";

const SHEET_ADDRESSES = [
  "/errors",
  "/error",
  "/errors2",
  "/error-states",
  "/when-things-go-wrong",
  "/_errors",
  "/reference/errors",
];
/** Text only the sheet has: its own heading, intro and section names. */
const SHEET_TEXT = [
  "When things go wrong.",
  "A reference sheet, not a page on the site",
  "A summary was not written",
  "A source has gone silent",
  "The page did not load",
];

await check(async (site, browser) => {
  for (const path of SHEET_ADDRESSES) {
    const res = await fetch(site.url + path);
    if (res.status !== 404)
      fail(`${path} answers ${res.status}: the reference sheet looks built as a page`);
  }
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  // Every page linked from the front page, in each language.
  const seen = new Set<string>();
  for (const home of ["/", "/zh/", "/ja/"]) {
    await open(page, site.url + home);
    const links = await page
      .locator("a[href]")
      .evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
    for (const href of [site.url + home, ...links]) {
      const u = new URL(href);
      if (u.origin !== site.url || seen.has(u.pathname)) continue;
      seen.add(u.pathname);
      const html = await (await fetch(site.url + u.pathname)).text();
      const shown = SHEET_TEXT.filter((t) => html.includes(t) && t !== "The page did not load");
      if (shown.length > 0) fail(`${u.pathname} shows the reference sheet's "${shown[0]}"`);
    }
  }
  // The message lives where the failure is: a failed front page shows it, not the sheet.
  const url = withFail("/", "edition");
  await open(page, site.url + url);
  const text = squash(await page.locator("body").innerText());
  if (!text.includes(WHOLE_PAGE.title)) fail(`${url}: the failure message is not shown in place`);
  const sheet = SHEET_TEXT.filter((t) => text.includes(t));
  if (sheet.length > 0)
    fail(`${url}: shows the reference sheet's "${sheet[0]}" around the message`);
  return `no reference-sheet route (${SHEET_ADDRESSES.length} addresses 404), none of ${seen.size} linked pages shows the sheet, and the message appears in place on a failed page`;
});
