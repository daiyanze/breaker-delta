/**
 * News search (`news_search`): Google News search results for a subject over
 * the review window, as RSS. The news evidence for the 14-day review (#79).
 *
 * Not the `google_news` discovery adapter, which reads one fixed AI search
 * and yields echoes; this one yields evidence only. Results the system
 * already holds as echoes (same normalised URL) are left out by the review
 * step, not here (`withoutOwnEchoes` in `@bd/core`).
 *
 * Item links are Google's own article pages and titles end with
 * " - Publisher", both kept as Google lists them; `publisher` is the link's
 * host name, written by code.
 */
import { parseFeed } from "../parse.ts";
import type { Evidence, VerificationAdapter } from "../verification.ts";

export interface NewsEvidence extends Evidence {
  kind: "news";
  url: string;
  title: string;
  publisher: string;
  /** Epoch ms; null when the item has no date. */
  publishedAt: number | null;
}

/** `2026-11-23` for a time on 2026-11-23 UTC. */
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

const DAY = 86_400_000;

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
    return parseFeed(body).map((item) => ({
      kind: "news" as const,
      url: item.url,
      title: item.title,
      publisher: new URL(item.url).hostname,
      publishedAt: item.publishedAt,
    }));
  },
};
