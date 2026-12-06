// Criterion: "A 429 from /search is an HTML page in the request's language
// (en, ja, zh), with Retry-After."
// Starts the real local site over fixtures. For each way a request names a
// language (no prefix, /ja and /zh prefixes, and Accept-Language ja or zh on
// an unprefixed arrival), one client sends /search until it is refused; then
// Chromium opens /search as that client. The answer must be 429 with a
// positive Retry-After and text/html, and the page Chromium shows must have
// <html lang> equal to the request's language, visible text in that
// language's script, and the site's Tide Paper stylesheet (the same
// stylesheets as the 200 search page in that language) loaded and applied.
// Saves a picture of each refused page into $ONUS_PICTURES.
import { join } from "node:path";
import { fail, floodUntil429, isDelay, launchBrowser, picturesDir, startSite } from "./lib.mjs";

const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const HAN = /\p{Script=Han}/u;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const LATIN_WORD = /[A-Za-z]{3,}/;

const CASES = [
  { name: "en", path: "/search?q=wave", lang: "en", accept: "en" },
  { name: "ja-prefix", path: "/ja/search?q=wave", lang: "ja", accept: "en" },
  { name: "zh-prefix", path: "/zh/search?q=wave", lang: "zh", accept: "en" },
  { name: "ja-accept-language", path: "/search?q=wave", lang: "ja", accept: "ja" },
  { name: "zh-accept-language", path: "/search?q=wave", lang: "zh", accept: "zh-CN,zh;q=0.9" },
];

function scriptProblem(lang, text) {
  if (lang === "ja" && !KANA.test(text)) return "has no kana";
  if (lang === "zh" && !HAN.test(text)) return "has no Han characters";
  if (lang === "zh" && KANA.test(text)) return "has kana (Japanese), not Chinese";
  if (lang === "en" && CJK.test(text)) return "has CJK characters";
  if (lang === "en" && !LATIN_WORD.test(text)) return "has no English words";
  return null;
}

/** What Chromium sees on the page it opened. */
const pageFacts = (page) =>
  page.evaluate(() => {
    const sheets = [...document.styleSheets]
      .map((s) => (s.href ? new URL(s.href).pathname : null))
      .filter((h) => h !== null)
      .sort();
    const body = document.body;
    return {
      lang: document.documentElement.lang,
      // biome-ignore lint/performance/useDomNodeTextContent: the visible text is what a reader sees
      text: body ? body.innerText : "",
      sheets,
      font: body ? getComputedStyle(body).fontFamily : "",
    };
  });

const site = await startSite();
const browser = await launchBrowser();
const pictures = picturesDir();
const proved = [];
try {
  let ip = 10;
  for (const c of CASES) {
    const headers = { "accept-language": c.accept };
    // The 200 page this request gets when not limited: the baseline.
    const fresh = await browser.newContext({
      extraHTTPHeaders: { ...headers, "cf-connecting-ip": `203.0.113.${ip++}` },
    });
    const freshPage = await fresh.newPage();
    const okRes = await freshPage.goto(site.url + c.path);
    if (okRes?.status() !== 200)
      fail(`${c.name}: the unlimited search page answered ${okRes?.status()}`);
    const base = await pageFacts(freshPage);
    await fresh.close();
    if (base.lang !== c.lang) {
      fail(`${c.name}: setup: the unlimited search page is lang="${base.lang}", not ${c.lang}`);
    }

    const client = `203.0.113.${ip++}`;
    const refused = await floodUntil429(site.url, c.path, {
      ...headers,
      "cf-connecting-ip": client,
      "sec-fetch-site": "none",
    });
    if (refused === null)
      fail(`${c.name}: 400 searches from one client were never refused with 429`);

    const ctx = await browser.newContext({
      viewport: { width: 1000, height: 800 },
      extraHTTPHeaders: { ...headers, "cf-connecting-ip": client },
    });
    const page = await ctx.newPage();
    const res = await page.goto(site.url + c.path);
    const status = res?.status();
    const type = res?.headers()["content-type"] ?? "";
    const retry = res?.headers()["retry-after"] ?? null;
    if (status !== 429)
      fail(`${c.name}: a refused client's search opened in a browser answered ${status}, not 429`);
    if (!isDelay(retry)) fail(`${c.name}: the 429 has no positive Retry-After (got ${retry})`);
    if (!type.includes("text/html")) {
      fail(
        `${c.name}: the 429 is ${type || "untyped"}, not an HTML page: ${refused.body.slice(0, 80)}`,
      );
    }
    const seen = await pageFacts(page);
    if (pictures)
      await page.screenshot({ path: join(pictures, `search-429-${c.name}.png`), fullPage: true });
    await ctx.close();
    if (seen.lang !== c.lang) fail(`${c.name}: the 429 page is lang="${seen.lang}", not ${c.lang}`);
    const problem = scriptProblem(c.lang, seen.text);
    if (problem)
      fail(`${c.name}: the 429 page's visible text ${problem}: ${seen.text.slice(0, 120)}`);
    if (JSON.stringify(seen.sheets) !== JSON.stringify(base.sheets)) {
      fail(
        `${c.name}: the 429 page loads stylesheets ${JSON.stringify(seen.sheets)}, not the site's ${JSON.stringify(base.sheets)}`,
      );
    }
    if (seen.font !== base.font) {
      fail(`${c.name}: the 429 page's body font is "${seen.font}", not the site's "${base.font}"`);
    }
    proved.push(`${c.name} (retry-after ${retry})`);
  }
} finally {
  await browser.close().catch(() => {});
  await site.stop();
}
console.log(
  `PASS: a rate-limited /search is a 429 HTML page with Retry-After, in the request's language and the site's stylesheets: ${proved.join(", ")}`,
);
