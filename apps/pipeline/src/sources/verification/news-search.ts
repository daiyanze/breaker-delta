/**
 * News search (`news_search`): Google News search results for a subject over
 * the review window, as RSS. The news evidence for the 14-day review (#79).
 *
 * Not the `google_news` discovery adapter, which reads one fixed AI search
 * and yields echoes; this one yields evidence only.
 *
 * Item links are Google's own article pages, never the outlet's URL, and
 * titles end with " - Outlet". So an article the system already holds as
 * an echo comes back under another URL. Each item therefore carries what
 * the review step needs to recognise it (`withoutOwnEchoes` in `@bd/core`):
 * its title with the outlet's suffix removed, the outlet's `<source url>`,
 * and the title as listed. `publisher` is the `<source>` name, or the
 * link's host name when the item has none.
 */
import { feedSources, parseFeed } from "../parse.ts";
import type { Evidence, VerificationAdapter } from "../verification.ts";

export interface NewsEvidence extends Evidence {
  kind: "news";
  url: string;
  /** The title without a trailing " - <outlet name>". */
  title: string;
  /** The title as the feed lists it. */
  listedTitle: string;
  publisher: string;
  /** The outlet's site, from `<source url>`; "" when the item names none. */
  sourceUrl: string;
  /** Epoch ms; null when the item has no date. */
  publishedAt: number | null;
}

/** `2026-11-23` for a time on 2026-11-23 UTC. */
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

const DAY = 86_400_000;

/** `title` without a trailing " - <outlet>" (any dash), when it has more before it. */
export function withoutOutlet(title: string, outlet: string): string {
  if (outlet === "") return title;
  for (const dash of [" - ", " – ", " — "]) {
    const suffix = `${dash}${outlet}`;
    if (title.endsWith(suffix) && title.length > suffix.length) {
      return title.slice(0, -suffix.length).trim();
    }
  }
  return title;
}

export const newsSearch: VerificationAdapter<NewsEvidence> = {
  sourceId: "news_search",
  format: "xml",
  urls({ subject, from, to }) {
    const s = subject.trim().replaceAll('"', " ").replace(/\s+/g, " ").trim();
    if (s === "" || !Number.isFinite(from) || !Number.isFinite(to) || from > to) return [];
    // `before:` excludes its day, so the last day is included by asking for the next.
    const q = `"${s}" after:${isoDay(from)} before:${isoDay(to + DAY)}`;
    const params = new URLSearchParams({ q, hl: "en-US", gl: "US", ceid: "US:en" });
    return [`https://news.google.com/rss/search?${params}`];
  },
  parse(body) {
    const items = parseFeed(body);
    const sources = feedSources(body);
    return items.map((item) => {
      const source = sources.get(item.url) ?? { name: "", url: "" };
      return {
        kind: "news" as const,
        url: item.url,
        title: withoutOutlet(item.title, source.name),
        listedTitle: item.title,
        publisher: source.name || new URL(item.url).hostname,
        sourceUrl: source.url,
        publishedAt: item.publishedAt,
      };
    });
  },
};
