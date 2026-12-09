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
 */
import { LanguageSchema } from "@bd/contracts";

export const BEAT_SECTIONS: readonly string[] = [
  "topic",
  "edition",
  "record",
  "search",
  "sources",
  "echoes",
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
];

const SECTION = new RegExp(`^/(?:(?:${LanguageSchema.options.join("|")})/)?([^/]+)(?:/|$)`);

/**
 * The address on `beatOrigin` that `url` moved to, or null when `url` is not
 * one of the site's. Only the path and query are kept, and the path always
 * starts with one `/` followed by a section, so the result stays on the beat.
 */
export function beatRedirect(url: URL, beatOrigin: string): string | null {
  const section = SECTION.exec(url.pathname)?.[1];
  if (section === undefined || !BEAT_SECTIONS.includes(section)) return null;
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
