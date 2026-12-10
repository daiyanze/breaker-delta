/**
 * Check 7: when one section's read fails (the classifieds' echoes, the
 * newsstand's edition list), the front page still answers 200, every other
 * section reads exactly as on a good day, the masthead is there, and the
 * failed section alone is replaced, in its place, by an explanation: new
 * words of its own, not the section's data. Read in Chromium.
 */
import { check, fail, open, PARTIAL_CASES, squash, WHOLE_PAGE, withFail } from "./harness.ts";

const lines = (s: string) => s.split("\n").map(squash).filter(Boolean);

await check(async (site, browser) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const read = async (url: string) => {
    const res = await open(page, site.url + url);
    if (res?.status() !== 200) fail(`${url}: status ${res?.status()}, the page did not render`);
    const blocks = await page
      .locator("main > *")
      .evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText));
    const masthead = squash(await page.locator("header").first().innerText());
    return { blocks, masthead, all: await page.locator("body").innerText() };
  };
  const summary: string[] = [];
  for (const { path, fail: query } of PARTIAL_CASES) {
    const good = await read(path);
    const url = withFail(path, query);
    const bad = await read(url);
    if (squash(bad.all).includes(WHOLE_PAGE.title))
      fail(`${url}: the whole page failed for one section's read`);
    if (!bad.masthead.includes("Breaker Delta")) fail(`${url}: the masthead is missing`);
    // The good page with exactly one section swapped.
    if (bad.blocks.length !== good.blocks.length) {
      fail(
        `${url}: ${bad.blocks.length} sections instead of ${good.blocks.length}: more than one section changed`,
      );
    }
    const changed = good.blocks
      .map((g, i) => i)
      .filter((i) => squash(good.blocks[i]) !== squash(bad.blocks[i]));
    if (changed.length !== 1)
      fail(`${url}: ${changed.length} sections differ from a good day, expected exactly one`);
    const i = changed[0] as number;
    const was = lines(good.blocks[i] as string);
    const now = lines(bad.blocks[i] as string);
    const known = new Set(lines(good.all));
    const fresh = now.filter((l) => !known.has(l) && l.length >= 20);
    if (fresh.length === 0)
      fail(`${url}: the "${was[0]}" section shows no explanation in its place`);
    const kept = now.filter((l) => was.includes(l));
    if (kept.length > 2)
      fail(`${url}: the "${was[0]}" section still shows its data (${kept.length} of its lines)`);
    summary.push(`${query} -> "${was[0]}" section replaced by "${fresh[0]?.slice(0, 50)}"`);
  }
  return `one failed read replaces only its own section, the rest of the front page is unchanged: ${summary.join("; ")}`;
});
