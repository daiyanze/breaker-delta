// Criterion: "The sitemap includes every language."
//
// Starts the real local site over the `busy` fixtures (English, Chinese and
// Japanese enabled), finds the sitemap the way a crawler does (the
// `Sitemap:` lines of /robots.txt, else /sitemap.xml; a sitemap index is
// followed), and checks it is a well-formed sitemap (sitemaps.org 0.9:
// namespace, one absolute <loc> per <url> on this site, no repeats, dated
// <lastmod> if any). Then, for the languages: the front page is listed in
// every enabled language; every page listed is listed in every enabled
// language; and every listed address is served (200, no redirect) as a page
// in its language (<html lang>). Over the `quiet` fixtures (English only) it
// checks the sitemap lists no page in a language that is not enabled.
import { LanguageSchema } from "../../packages/contracts/src/shared.ts";
import { fail, pathIn, splitLanguage, withSite } from "./site.mjs";
import { kids, parseXml } from "./xml.mjs";

const SITEMAP = "http://www.sitemaps.org/schemas/sitemap/0.9";
const W3C_DATE = /^\d{4}(-\d{2}(-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?)?)?$/;
const ALL_LANGUAGES = LanguageSchema.options;

async function readSitemap(url, get) {
  let starts = [];
  const robots = await get("/robots.txt");
  if (robots.status === 200) {
    for (const line of (await robots.text()).split(/\r?\n/)) {
      const m = /^\s*sitemap\s*:\s*(\S+)/i.exec(line);
      if (m) starts.push(new URL(m[1], url));
    }
  }
  const viaRobots = starts.length > 0;
  if (!viaRobots) starts = [new URL("/sitemap.xml", url)];

  const locs = [];
  const queue = [...starts];
  const read = new Set();
  while (queue.length > 0) {
    const at = queue.shift();
    if (at.origin !== new URL(url).origin) fail(`the sitemap ${at.href} is not on this site`);
    if (read.has(at.pathname + at.search)) continue;
    read.add(at.pathname + at.search);
    const res = await get(at.pathname + at.search);
    if (res.status !== 200)
      fail(
        `the sitemap ${at.pathname} answered ${res.status}${viaRobots ? "" : " (and /robots.txt names none)"}`,
      );
    const type = (res.headers.get("content-type") ?? "").toLowerCase();
    if (!/^(application|text)\/xml\b/.test(type))
      fail(`${at.pathname} is served as "${type}", not XML`);
    let root;
    try {
      root = parseXml(await res.text());
    } catch (err) {
      fail(`${at.pathname} is not well-formed XML: ${err.message}`);
    }
    if (root.ns !== SITEMAP) fail(`${at.pathname}'s root is not in the sitemaps.org namespace`);
    const item = root.local === "sitemapindex" ? "sitemap" : root.local === "urlset" ? "url" : null;
    if (item === null)
      fail(`${at.pathname}'s root is <${root.local}>, not <urlset> or <sitemapindex>`);
    for (const node of kids(root, SITEMAP, item)) {
      const loc = kids(node, SITEMAP, "loc");
      if (loc.length !== 1) fail(`a <${item}> in ${at.pathname} has ${loc.length} <loc>`);
      const text = loc[0].text.trim();
      if (!/^https?:\/\//.test(text)) fail(`<loc>${text}</loc> is not an absolute URL`);
      const lastmod = kids(node, SITEMAP, "lastmod")[0];
      if (lastmod && !W3C_DATE.test(lastmod.text.trim()))
        fail(`<lastmod>${lastmod.text}</lastmod> is not a W3C date`);
      if (item === "sitemap") queue.push(new URL(text));
      else locs.push(new URL(text));
    }
  }
  if (locs.length > 50000) fail(`${locs.length} URLs, over the sitemap limit`);
  return { locs, viaRobots };
}

// 1. Busy: three languages.
const busy = await withSite("busy", async ({ url, queries, get }) => {
  const meta = await queries.siteMeta();
  if (meta.languages.length < 2) fail("the busy fixtures should enable more than one language");
  const { locs, viaRobots } = await readSitemap(url, get);
  if (locs.length === 0) fail("the sitemap lists no page");
  const origin = new URL(url).origin;
  const seen = new Set();
  for (const loc of locs) {
    if (loc.origin !== origin) fail(`${loc.href} is not on this site (${origin})`);
    const key = loc.pathname + loc.search;
    if (seen.has(key)) fail(`${key} is listed twice`);
    seen.add(key);
  }
  for (const lang of meta.languages) {
    const front = pathIn("/", lang, meta);
    if (!seen.has(front)) fail(`the front page in "${lang}" (${front}) is not in the sitemap`);
  }
  const pages = new Set();
  for (const loc of locs) {
    const { path } = splitLanguage(loc.pathname, meta);
    pages.add(path + loc.search);
  }
  for (const page of pages) {
    const [path, search = ""] = page.split(/(?=\?)/);
    for (const lang of meta.languages) {
      const want = pathIn(path, lang, meta) + search;
      if (!seen.has(want)) fail(`${page} is listed, but not in "${lang}" (${want})`);
    }
  }
  for (const loc of locs) {
    const res = await get(loc.pathname + loc.search);
    if (res.status !== 200) fail(`${loc.pathname} is listed but answered ${res.status}`);
    const { lang } = splitLanguage(loc.pathname, meta);
    const htmlLang = /<html[^>]*\blang="([^"]+)"/i.exec(await res.text())?.[1];
    if (htmlLang !== lang)
      fail(`${loc.pathname} is listed as "${lang}" but the page is lang="${htmlLang}"`);
  }
  return { languages: meta.languages, pages: pages.size, urls: locs.length, viaRobots };
});

// 2. Quiet: English only, so no page in another language.
const quiet = await withSite("quiet", async ({ url, queries, get }) => {
  const meta = await queries.siteMeta();
  const { locs } = await readSitemap(url, get);
  if (locs.length === 0) fail("the English-only site's sitemap lists no page");
  for (const loc of locs) {
    for (const lang of ALL_LANGUAGES) {
      if (meta.languages.includes(lang)) continue;
      if (loc.pathname === `/${lang}` || loc.pathname.startsWith(`/${lang}/`)) {
        fail(
          `the English-only site's sitemap lists ${loc.pathname}, a language that is not enabled`,
        );
      }
    }
  }
  return { urls: locs.length };
});

console.log(
  `PASS: the sitemap (${busy.viaRobots ? "named in robots.txt" : "/sitemap.xml"}) lists all ${busy.pages} pages in every enabled language (${busy.languages.join(", ")}; ${busy.urls} URLs, each served in its language); the English-only site lists ${quiet.urls} URLs, none in a language it does not enable`,
);
process.exit(0);
