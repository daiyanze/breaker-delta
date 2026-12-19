/**
 * The site's old addresses on the root domain (ADR 0026, section 10; owner,
 * 2026-12-09): before the landing page, `breakerdelta.com` was the site. A
 * path the site serves, with or without a language prefix, answers with a
 * redirect to the same path and query on the live beat, which then serves
 * it (and redirects `/en/…` itself). Any other path is the landing page's
 * to answer.
 *
 * The sections are the first segments of the site's paths
 * (`apps/web/src/core`: its route table, the subscription and desk routes,
 * the API, share cards and its files). `test/redirects.test.ts` reads every
 * path literal in the site's source and fails when one names a section
 * this list lacks.
 *
 * The site's addresses before 1.0 (ADR 0029, item 7) are sections too: the
 * beat moves each to its v1 page (`apps/web/src/core/old-addresses.ts`).
 * `data` and the `source-` prefix are matched by patterns there, which the
 * test's scan does not read, so they are listed by hand.
 */
import { LANGUAGE_TAGS, LanguageSchema } from "@bd/contracts";

export const BEAT_SECTIONS: readonly string[] = [
  "topic",
  "edition",
  "record",
  "search",
  "sources",
  "echoes",
  "reports",
  "waves",
  "tide",
  "changes",
  "about",
  "privacy",
  "terms",
  "api",
  "og",
  "subscribe",
  "unsubscribe",
  "subscription",
  "confirm",
  "admin",
  "feed.xml",
  "llms.txt",
  "openapi.json",
  "mcp",
  // Before 1.0 (ADR 0029).
  "track-record",
  "rising",
  "archive",
  "categories",
  "category",
  "level",
  "landing",
  "submit",
  "atom.xml",
  "data",
];

/** First segments that are a section by their start: `/source-<key>` (ADR 0029). */
export const BEAT_SECTION_PREFIXES: readonly string[] = ["source-"];

/** Language prefixes: each language's (`/zh-hans/`, ADR 0032) and the codes the site had before (`/zh/`). */
const PREFIXES = [
  ...new Set([
    ...LanguageSchema.options.map((l) => LANGUAGE_TAGS[l].toLowerCase()),
    ...LanguageSchema.options,
  ]),
];

const SECTION = new RegExp(`^/(?:(?:${PREFIXES.join("|")})/)?([^/]+)(?:/|$)`);

/**
 * The address on `beatOrigin` that `url` moved to, or null when `url` is not
 * one of the site's. Only the path and query are kept, and the path always
 * starts with one `/` followed by a section, so the result stays on the beat.
 */
export function beatRedirect(url: URL, beatOrigin: string): string | null {
  const section = SECTION.exec(url.pathname)?.[1];
  if (section === undefined) return null;
  const known =
    BEAT_SECTIONS.includes(section) ||
    BEAT_SECTION_PREFIXES.some((p) => section.startsWith(p) && section.length > p.length);
  if (!known) return null;
  return beatOrigin + url.pathname + url.search;
}

/**
 * 301 for a GET or HEAD (ADR 0026). Anything else answers 308, which keeps
 * the method and body: the case it serves is a mail program's one-click
 * unsubscribe (RFC 8058, a POST to `/unsubscribe`) from an email sent while
 * the site was on the root domain. A form posted from the old address to
 * `/subscribe` gains nothing: the beat refuses a POST from another origin.
 */
export function redirectTo(location: string, method: string): Response {
  const status = method === "GET" || method === "HEAD" ? 301 : 308;
  return new Response(null, { status, headers: { location } });
}
