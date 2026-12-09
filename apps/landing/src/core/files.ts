/**
 * The landing page's sitemap and robots rules (#488). The sitemap lists the
 * front page in each language with its alternates, as the site's does
 * (`apps/web/src/core/files.ts`).
 */
import { alternates, LANGUAGES, pathIn } from "./languages.ts";

export const SITEMAP_PATH = "/sitemap.xml";
export const ROBOTS_PATH = "/robots.txt";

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
