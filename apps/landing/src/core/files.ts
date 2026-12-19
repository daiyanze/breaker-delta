/**
 * The landing page's sitemap and robots rules (#488). The sitemap lists the
 * front page in each language with its alternates, as the site's does
 * (`apps/web/src/core/files.ts`).
 */
import type { Beat } from "./beats.ts";
import { alternates, LANGUAGES, pathIn } from "./languages.ts";
import { DOCS, REPOSITORY } from "./links.ts";

export const SITEMAP_PATH = "/sitemap.xml";
export const ROBOTS_PATH = "/robots.txt";
/** For agents (AgentReady AR-READ-07, AR-FIND-04): what Breaker Delta is, and where each beat's files are. */
export const LLMS_PATH = "/llms.txt";
export const AI_CATALOG_PATH = "/.well-known/ai-catalog.json";

/** Named on every page, for an agent that reads headers (AgentReady AR-READ-06). */
export const AGENT_LINK_HEADER = [
  `<${LLMS_PATH}>; rel="alternate"; type="text/markdown"`,
  `<${AI_CATALOG_PATH}>; rel="ai-catalog"; type="application/ai-catalog+json"`,
].join(", ");

/** The pages, by their path without a language. */
const PAGES = ["/"] as const;

/** Text for XML, as the site's `xml` (`apps/web/src/core/files.ts`): no character XML 1.0 forbids, five escapes. */
const xml = (value: string) =>
  value
    .replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

const text = (body: string, type: string) =>
  new Response(body, { headers: { "content-type": `${type}; charset=utf-8` } });

export function serveSitemap(url: URL): Response {
  const urls = PAGES.flatMap((page) =>
    LANGUAGES.map((lang) =>
      [
        "  <url>",
        `    <loc>${xml(url.origin + pathIn(page, lang))}</loc>`,
        ...alternates(page, url.origin)
          .filter((a) => a.hreflang !== "x-default")
          .map(
            (a) =>
              `    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${xml(a.href)}"/>`,
          ),
        "  </url>",
      ].join("\n"),
    ),
  );
  return text(
    [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
      ...urls,
      "</urlset>",
      "",
    ].join("\n"),
    "application/xml",
  );
}

export function serveRobots(url: URL): Response {
  return text(
    ["User-agent: *", "Allow: /", "", `Sitemap: ${url.origin}${SITEMAP_PATH}`, ""].join("\n"),
    "text/plain",
  );
}

/**
 * `llms.txt` (llmstxt.org): what Breaker Delta is, each live beat with its
 * files for agents (its own `llms.txt`, MCP server and OpenAPI document,
 * `apps/web/src/core/files.ts`), the docs and the repository.
 */
export function serveLlms(url: URL, beats: readonly Beat[]): Response {
  const live = beats.filter((b) => b.live);
  const body = [
    "# Breaker Delta",
    "",
    "> Finds waves in the news: stories that enough independent sources carry at once. Each beat is a site on one subject; wave detection, height and rank are computed by code, and summaries cite sources by their own items. Open source: run your own.",
    "",
    "## Beats",
    "",
    ...live.flatMap((b) => [
      `- [${b.name.en}](${b.origin}/): ${b.line.en}`,
      `  - [llms.txt](${b.origin}/llms.txt), [MCP server](${b.origin}/mcp) (read-only, no key), [OpenAPI](${b.origin}/openapi.json), [Atom feed](${b.origin}/feed.xml)`,
    ]),
    "",
    "## Docs",
    "",
    `- [Docs](${DOCS}/): reading a beat, its API and MCP server, running your own`,
    `- [Docs for agents](${DOCS}/llms.txt): every page as Markdown`,
    `- [Source code](${REPOSITORY}): Apache-2.0`,
    "",
    `This page in other languages: ${LANGUAGES.filter((l) => l !== "en")
      .map((l) => url.origin + pathIn("/", l))
      .join(", ")}`,
    "",
  ].join("\n");
  return text(body, "text/markdown");
}

/**
 * The AI Catalog (Agent-Card/ai-catalog 1.0): each live beat's own catalog,
 * nested, and the docs' `llms.txt`.
 */
export function serveAiCatalog(url: URL, beats: readonly Beat[]): Response {
  const id = (name: string) => `urn:air:${url.hostname}:${name}`;
  const catalog = {
    specVersion: "1.0",
    host: { displayName: "Breaker Delta", documentationUrl: `${DOCS}/` },
    entries: [
      ...beats
        .filter((b) => b.live)
        .map((b) => ({
          identifier: id(`catalog:${b.slug}`),
          displayName: b.name.en,
          type: "application/ai-catalog+json",
          url: `${b.origin}${AI_CATALOG_PATH}`,
          description: b.line.en,
        })),
      {
        identifier: id("docs:llms"),
        displayName: "Breaker Delta docs",
        type: "text/markdown",
        url: `${DOCS}/llms.txt`,
        description: "Every page of the docs as Markdown.",
      },
    ],
  };
  return text(`${JSON.stringify(catalog, null, 2)}\n`, "application/ai-catalog+json");
}
