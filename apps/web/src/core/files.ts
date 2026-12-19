/**
 * The site's machine-readable files (#67): the Atom feed of waves formed,
 * the sitemap, `robots.txt` and `llms.txt`, and for agents (AgentReady)
 * the API's OpenAPI document and the AI Catalog. Each is a `Response` built from
 * the read contracts, like a page, but none is HTML, so none goes through
 * `renderDocument`: the feed and the sitemap are XML text, escaped here.
 *
 * The feed is a page of the site, so it has one address per enabled
 * language (`/feed.xml`, `/zh-hans/feed.xml`); the other three are about the
 * whole site and exist only at the root. None of them is sent to another
 * language by the browser's `Accept-Language`: a crawler or a feed reader
 * fetches the address it was given.
 */
import { LANGUAGE_TAGS, type Language, type ReadQueries, type SiteMeta } from "@bd/contracts";
import { API_PREFIX } from "./api.ts";
import { pathIn } from "./languages.ts";
import { MCP_PATH, SERVER_CARD_PATH } from "./mcp.ts";
import { OPENAPI_PATH, OPENAPI_TYPE, serveOpenApi } from "./openapi.ts";
import { ABOUT_PATH } from "./pages/about.tsx";
import { ARCHIVE_PATH } from "./pages/archive-path.ts";
import { headline } from "./pages/front.tsx";
import { REPORTS_PATH } from "./pages/reports-path.ts";
import { SEARCH_PATH } from "./pages/search.tsx";
import { SOURCES_PATH, sourcePath } from "./pages/sources.tsx";
import { TIDE_PATH } from "./pages/tide.tsx";
import { topicPath } from "./pages/topic.tsx";
import { WAVES_PATH } from "./pages/waves-path.ts";
import { translator } from "./strings/index.ts";

export const FEED_PATH = "/feed.xml";
export const SITEMAP_PATH = "/sitemap.xml";
export const ROBOTS_PATH = "/robots.txt";
export const LLMS_PATH = "/llms.txt";
/** The AI Catalog (AgentReady AR-FIND-04): every file this site has for agents. */
export const AI_CATALOG_PATH = "/.well-known/ai-catalog.json";

const ROOT_FILES: ReadonlySet<string> = new Set([
  FEED_PATH,
  SITEMAP_PATH,
  ROBOTS_PATH,
  LLMS_PATH,
  OPENAPI_PATH,
  AI_CATALOG_PATH,
]);

/** The files at the root, with no language prefix. */
export const isRootFile = (path: string) => ROOT_FILES.has(path);

/**
 * The files agents look for, named on every page (AgentReady AR-READ-06):
 * as `<link>`s in the head (`pageLanguages`) and as one `Link` header
 * (RFC 8288) on every HTML answer (`site.ts`), for an agent that reads
 * headers and not the page. Paths, so each names the address it was read at.
 */
export const AGENT_LINKS: readonly { rel: string; href: string; type: string; title?: string }[] = [
  { rel: "alternate", href: LLMS_PATH, type: "text/markdown", title: "llms.txt" },
  { rel: "service-desc", href: OPENAPI_PATH, type: OPENAPI_TYPE },
  { rel: "ai-catalog", href: AI_CATALOG_PATH, type: "application/ai-catalog+json" },
];

export const AGENT_LINK_HEADER = AGENT_LINKS.map(
  (l) => `<${l.href}>; rel="${l.rel}"; type="${l.type}"`,
).join(", ");

/**
 * Entries the feed holds at most: the newest waves formed. A display size
 * like a page's length, not a rule of the pipeline, so not a setting.
 */
export const FEED_ENTRIES = 100;

/** Sections every language has, listed in the sitemap. */
const SECTIONS = ["/", REPORTS_PATH, WAVES_PATH, TIDE_PATH, SOURCES_PATH];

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
  const { waves: changes } = await queries.wavesFormed({ limit: FEED_ENTRIES });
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
 * `llms.txt` (llmstxt.org, AgentReady AR-READ-07): what the site is and
 * where its parts are, in Markdown, for a model reading the site. In
 * English, the language this format's readers expect.
 */
export function serveLlms(url: URL, meta: SiteMeta): Response {
  const at = (path: string) => url.origin + path;
  const other = meta.languages.find((l) => l !== meta.defaultLanguage) ?? meta.defaultLanguage;
  const body = [
    `# ${meta.siteName}`,
    "",
    "> Collects echoes (items) from many sources, groups them into topics, and flags a topic as a wave when enough independent sources agree. Wave detection, height and rank are computed by code; summaries cite sources by their own items.",
    "",
    `Runs every ${meta.runIntervalMinutes} minutes. Languages: ${meta.languages.join(", ")}. Pages in a language other than ${meta.defaultLanguage} have the language as a path prefix, for example ${pathIn("/", other, meta)}. Every page is plain HTML from the server; no script is needed to read it.`,
    "",
    "## Pages",
    "",
    `- [Front page](${at("/")}): the tallest waves up now`,
    `- [Reports](${at(REPORTS_PATH)}): the daily, weekly and monthly reports, the tallest waves of each period`,
    `- [All waves](${at(WAVES_PATH)}): every wave up now, ranked by height`,
    `- [Tide table](${at(TIDE_PATH)}): when today's waves formed`,
    `- [Sources](${at(SOURCES_PATH)}): the source groups; outlets in one group count as one source`,
    `- [Archive](${at(ARCHIVE_PATH)}): earlier days' editions`,
    `- [About](${at(ABOUT_PATH)}): what the site is and how a wave is decided`,
    `- Topic pages: ${at("/topic/<slug>")}, one topic with its echoes, summary and history`,
    "",
    "## API",
    "",
    `- [OpenAPI](${at(OPENAPI_PATH)}): the read API's contract, JSON, no key; ${meta.apiRateLimit} requests a minute per client`,
    `- [Board](${at(`${API_PREFIX}/board`)}): the current edition as JSON`,
    `- Topic: ${at(`${API_PREFIX}/topics/<slug>`)}, one topic as JSON, summaries in every language`,
    "",
    "## MCP",
    "",
    `- MCP server: ${at(MCP_PATH)}, Streamable HTTP, read-only, no key. Tools: get_board, get_topic, search`,
    `- [Server card](${at(SERVER_CARD_PATH)}): what a client needs before it connects`,
    "",
    "## Feeds",
    "",
    `- [Atom feed](${at(FEED_PATH)}): waves formed, newest first`,
    `- [Sitemap](${at(SITEMAP_PATH)}): every page in every language`,
    `- [AI Catalog](${at(AI_CATALOG_PATH)}): these files, for agents`,
    ...(meta.docsUrl === ""
      ? []
      : [
          "",
          "## Docs",
          "",
          `- [Docs](${meta.docsUrl}): reading the site, the API, running your own`,
        ]),
    "",
  ].join("\n");
  return text(body, "text/markdown");
}

/**
 * The AI Catalog (Agent-Card/ai-catalog 1.0, AgentReady AR-FIND-04): the
 * files this site has for agents, by their media types.
 */
export function serveAiCatalog(url: URL, meta: SiteMeta): Response {
  const id = (name: string) => `urn:air:${url.hostname}:${name}`;
  const at = (path: string) => url.origin + path;
  const catalog = {
    specVersion: "1.0",
    host: {
      displayName: meta.siteName,
      ...(meta.docsUrl === "" ? {} : { documentationUrl: meta.docsUrl }),
    },
    entries: [
      {
        identifier: id("mcp:news"),
        displayName: `${meta.siteName} MCP server`,
        type: "application/mcp-server-card+json",
        url: at(SERVER_CARD_PATH),
        description: "Read-only tools: the board, one topic, search. No key.",
      },
      {
        identifier: id("api:read"),
        displayName: `${meta.siteName} read API`,
        type: OPENAPI_TYPE,
        url: at(OPENAPI_PATH),
        description: "The board and every topic as JSON. Read-only, no key.",
      },
      {
        identifier: id("docs:llms"),
        displayName: "llms.txt",
        type: "text/markdown",
        url: at(LLMS_PATH),
        description: "What the site is and where its parts are.",
      },
      {
        identifier: id("feed:waves"),
        displayName: "Waves formed",
        type: "application/atom+xml",
        url: at(FEED_PATH),
        description: "An Atom feed of new waves, newest first.",
      },
    ],
  };
  return text(`${JSON.stringify(catalog, null, 2)}\n`, "application/ai-catalog+json");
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
  if (path === OPENAPI_PATH) return Promise.resolve(serveOpenApi(url, meta));
  if (path === AI_CATALOG_PATH) return Promise.resolve(serveAiCatalog(url, meta));
  return null;
}
