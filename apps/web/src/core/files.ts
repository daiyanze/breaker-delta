/**
 * The site's machine-readable files (#67): the Atom feed of waves formed,
 * the sitemap, `robots.txt` and `llms.txt`. Each is a `Response` built from
 * the read contracts, like a page, but none is HTML, so none goes through
 * `renderDocument`: the feed and the sitemap are XML text, escaped here.
 *
 * The feed is a page of the site, so it has one address per enabled
 * language (`/feed.xml`, `/zh-hans/feed.xml`); the other three are about the
 * whole site and exist only at the root. None of them is sent to another
 * language by the browser's `Accept-Language`: a crawler or a feed reader
 * fetches the address it was given.
 */
import {
  type Change,
  LANGUAGE_TAGS,
  type Language,
  type ReadQueries,
  type SiteMeta,
} from "@bd/contracts";
import { pathIn } from "./languages.ts";
import { CHANGES_PATH } from "./pages/changes.tsx";
import { ECHOES_PATH } from "./pages/classifieds.tsx";
import { headline } from "./pages/front.tsx";
import { SEARCH_PATH } from "./pages/search.tsx";
import { SOURCES_PATH, sourcePath } from "./pages/sources.tsx";
import { topicPath } from "./pages/topic.tsx";
import { TRACK_RECORD_PATH } from "./pages/verdicts.tsx";
import { WAVES_PATH } from "./pages/waves-path.ts";
import { translator } from "./strings/index.ts";

export const FEED_PATH = "/feed.xml";
export const SITEMAP_PATH = "/sitemap.xml";
export const ROBOTS_PATH = "/robots.txt";
export const LLMS_PATH = "/llms.txt";

/** The files at the root, with no language prefix. */
export const isRootFile = (path: string) =>
  path === FEED_PATH || path === SITEMAP_PATH || path === ROBOTS_PATH || path === LLMS_PATH;

/**
 * Entries the feed holds at most: the newest waves formed. A display size
 * like a page's length, not a rule of the pipeline, so not a setting.
 */
export const FEED_ENTRIES = 100;

/** Sections every language has, listed in the sitemap. */
const SECTIONS = ["/", WAVES_PATH, TRACK_RECORD_PATH, CHANGES_PATH, ECHOES_PATH, SOURCES_PATH];

/**
 * Text for XML content and attribute values. Characters outside XML 1.0's
 * Char production (C0 controls but tab, LF and CR; U+FFFE, U+FFFF; lone
 * surrogates) are dropped: a fetched headline holding one would make the
 * whole document ill-formed.
 */
export function xml(text: string): string {
  return text
    .replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

const text = (body: string, type: string) =>
  new Response(body, { headers: { "content-type": `${type}; charset=utf-8` } });

/** The text in `lang`, else the first one. */
function inLanguage(texts: readonly { lang: Language; text: string }[], lang: Language): string {
  return (texts.find((t) => t.lang === lang) ?? texts[0])?.text ?? "";
}

/** The newest `FEED_ENTRIES` wave-formed changes, newest first. */
async function wavesFormed(queries: ReadQueries): Promise<Change[]> {
  const formed: Change[] = [];
  let before: string | null = null;
  do {
    const page = await queries.changes(
      before === null ? { types: ["wave_formed"] } : { types: ["wave_formed"], before },
    );
    for (const run of page.runs) {
      for (const change of run.changes) if (change.type === "wave_formed") formed.push(change);
    }
    before = page.nextBefore;
  } while (before !== null && formed.length < FEED_ENTRIES);
  return formed.slice(0, FEED_ENTRIES);
}

/**
 * The Atom feed (RFC 4287) of waves formed, in `lang`: one entry per wave
 * formed, newest first, linking to the topic's page in that language. The
 * site is the author of every entry.
 */
export async function serveFeed(
  url: URL,
  lang: Language,
  queries: ReadQueries,
  meta: SiteMeta,
): Promise<Response> {
  const t = translator(lang);
  const origin = url.origin;
  const changes = await wavesFormed(queries);
  const updated = changes.reduce<string | null>(
    (latest, c) => (latest === null || Date.parse(c.at) > Date.parse(latest) ? c.at : latest),
    meta.lastRunAt,
  );
  const entries = changes.map((change) => {
    const page = origin + pathIn(topicPath(change.topic.slug), lang, meta);
    return [
      "  <entry>",
      `    <id>${xml(`${origin}${topicPath(change.topic.slug)}#formed-${change.id}`)}</id>`,
      `    <title>${xml(headline(change.topic, lang).text)}</title>`,
      `    <link rel="alternate" type="text/html" href="${xml(page)}"/>`,
      `    <published>${xml(change.at)}</published>`,
      `    <updated>${xml(change.at)}</updated>`,
      `    <summary>${xml(inLanguage(change.detail, lang))}</summary>`,
      "  </entry>",
    ].join("\n");
  });
  const self = origin + pathIn(FEED_PATH, lang, meta);
  const body = [
    '<?xml version="1.0" encoding="utf-8"?>',
    `<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${LANGUAGE_TAGS[lang]}">`,
    `  <id>${xml(self)}</id>`,
    `  <title>${xml(`${meta.siteName}: ${t("changes.filter.wave_formed")}`)}</title>`,
    `  <updated>${xml(updated ?? "1970-01-01T00:00:00Z")}</updated>`,
    `  <author><name>${xml(meta.siteName)}</name></author>`,
    `  <link rel="self" type="application/atom+xml" href="${xml(self)}"/>`,
    `  <link rel="alternate" type="text/html" href="${xml(origin + pathIn("/", lang, meta))}"/>`,
    ...entries,
    "</feed>",
    "",
  ].join("\n");
  return text(body, "application/atom+xml");
}

/**
 * Every page the sitemap lists, without a language: the sections, the
 * topics up now (the latest edition's ranking) and the source groups of
 * the sources list. Search is left out: its results are not pages to
 * index.
 *
 * It reads two lists and no page: on Cloudflare a Worker invocation may
 * send D1 only so many statements, and a topic page takes about 25 and a
 * source page about 10, so reading every one took the sitemap past the
 * limit once a day held some 80 waves (it answered 500). Each listed
 * group has a page, and a ranked topic has one unless the desk merged it
 * after the run: that address redirects to the topic it went into, which
 * a crawler follows.
 */
async function sitemapPages(queries: ReadQueries): Promise<string[]> {
  const [edition, sources] = await Promise.all([queries.edition(), queries.sources()]);
  return [
    ...SECTIONS,
    ...(edition?.ranking ?? []).map((row) => topicPath(row.slug)),
    ...sources.groups.map((group) => sourcePath(group.id)),
  ];
}

/**
 * The sitemap (sitemaps.org 0.9): each page in every enabled language, with
 * `xhtml:link` alternates naming the others, as the pages' heads do.
 */
export async function serveSitemap(
  url: URL,
  queries: ReadQueries,
  meta: SiteMeta,
): Promise<Response> {
  const origin = url.origin;
  const urls: string[] = [];
  for (const page of await sitemapPages(queries)) {
    const alternates = meta.languages.map(
      (lang) =>
        `    <xhtml:link rel="alternate" hreflang="${LANGUAGE_TAGS[lang]}" href="${xml(origin + pathIn(page, lang, meta))}"/>`,
    );
    for (const lang of meta.languages) {
      urls.push(
        [
          "  <url>",
          `    <loc>${xml(origin + pathIn(page, lang, meta))}</loc>`,
          ...(meta.languages.length > 1 ? alternates : []),
          "  </url>",
        ].join("\n"),
      );
    }
  }
  const body = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
  return text(body, "application/xml");
}

/**
 * The robots rules: every crawler may read the site, except search results
 * (an endless space of addresses) in every enabled language; the sitemap
 * is named. Pages still carry `noindex` until
 * launch (`siteHead`), which a crawler can only read when it may fetch them.
 */
export function serveRobots(url: URL, meta: SiteMeta): Response {
  const lines = [
    "User-agent: *",
    "Allow: /",
    ...meta.languages.map((lang) => `Disallow: ${pathIn(SEARCH_PATH, lang, meta)}`),
    "",
    `Sitemap: ${url.origin}${SITEMAP_PATH}`,
    "",
  ];
  return text(lines.join("\n"), "text/plain");
}

/**
 * `llms.txt` (llmstxt.org): what the site is and where its parts are, in
 * Markdown, for a model reading the site. In English, the language this
 * format's readers expect.
 */
export function serveLlms(url: URL, meta: SiteMeta): Response {
  const at = (path: string) => url.origin + path;
  const body = [
    `# ${meta.siteName}`,
    "",
    "> Collects echoes (items) from many sources, groups them into topics, and flags a topic as a wave when enough independent sources agree. Wave detection, height and rank are computed by code; summaries cite sources by their own items.",
    "",
    `Runs every ${meta.runIntervalMinutes} minutes. Languages: ${meta.languages.join(", ")}. Pages in a language other than ${meta.defaultLanguage} have the language as a path prefix, for example /${meta.languages.find((l) => l !== meta.defaultLanguage) ?? meta.defaultLanguage}/.`,
    "",
    "## Pages",
    "",
    `- [Front page](${at("/")}): the tallest waves up now`,
    `- [All waves](${at(WAVES_PATH)}): every wave up now, ranked by height`,
    `- [Changes](${at(CHANGES_PATH)}): every change, by run: waves formed, rising, summaries, corrections, withdrawals, verdicts, waves gone flat`,
    `- [Track record](${at(TRACK_RECORD_PATH)}): the predictions registered when waves formed, and their verdicts`,
    `- [Echoes](${at(ECHOES_PATH)}): today's items not in a wave`,
    `- [Sources](${at(SOURCES_PATH)}): the source groups; outlets in one group count as one source`,
    "",
    "## Feeds",
    "",
    `- [Atom feed](${at(FEED_PATH)}): waves formed, newest first`,
    `- [Sitemap](${at(SITEMAP_PATH)}): every page in every language`,
    "",
  ].join("\n");
  return text(body, "text/markdown");
}

/**
 * The file at `path` (without a language), or null when it names none.
 * `prefixed` is true when the address had a language prefix: only the feed
 * has one.
 */
export function serveFile(
  url: URL,
  path: string,
  lang: Language,
  prefixed: boolean,
  queries: ReadQueries,
  meta: SiteMeta,
): Promise<Response> | null {
  if (path === FEED_PATH) return serveFeed(url, lang, queries, meta);
  if (prefixed) return null;
  if (path === SITEMAP_PATH) return serveSitemap(url, queries, meta);
  if (path === ROBOTS_PATH) return Promise.resolve(serveRobots(url, meta));
  if (path === LLMS_PATH) return Promise.resolve(serveLlms(url, meta));
  return null;
}
