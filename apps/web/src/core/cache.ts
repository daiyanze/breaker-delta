/**
 * The site's page cache (#70). It holds rendered pages so a visit does not
 * send the page's statements again; the pipeline drops them through the
 * `SiteCache` port (`purge.ts`) after compute writes the board and after
 * commit publishes summaries.
 *
 * - **What is kept.** A GET with no query string whose page answered 200:
 *   paths only name things that exist, so the cache cannot be filled with
 *   made-up keys. The key is the adapter's scope (which query layer, and a
 *   stamp of the settings it read), when a value the privacy page states
 *   last changed (#467), the request's origin and the page's
 *   language and path, after the language redirect: a page links to its own
 *   origin (hreflang, share card), so one host's page is never served to
 *   another, and a settings change is seen on the next request.
 * - **Tags.** Every page shows the board as of the latest run, so every
 *   page is tagged `board`; a topic's page is also tagged `topic-<id>`. The
 *   tags are sent as the `Cache-Tag` header. A purge drops what is tagged
 *   `board` or one of its topics.
 * - **Age.** An entry is served for `siteCacheSeconds` (settings) at most.
 *   A purge reaches the cache of the process it lands in; on Cloudflare
 *   another isolate may hold its own copy, which the age bounds.
 *
 * It holds memory only: the site never writes the content database
 * (invariant 7). On Cloudflare a page request is answered by the shared
 * cache in front of the site instead (ADR 0027), which the same purge
 * drops by the same tags; this cache then serves only when that fails.
 */
import type { PurgeRequest } from "@bd/ports";

/**
 * A short stamp of what a page is made from besides its path (the query
 * layer and its settings), for the cache key: a settings change makes new
 * keys, so the next request renders anew.
 */
export async function stampOf(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest).slice(0, 12)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** The tag on every cached page: it shows the board of the latest run. */
export const BOARD_TAG = "board";

export function topicTag(topicId: string): string {
  return `topic-${topicId}`;
}

interface Entry {
  body: string;
  headers: [string, string][];
  tags: readonly string[];
  storedAt: number;
}

export interface PageCache {
  /** The cached page, or null when there is none younger than `maxAgeMs`. */
  get(key: string, maxAgeMs: number): Response | null;
  /** Keep a 200 page under its `Cache-Tag` header's tags; returns the page to send. */
  put(key: string, response: Response, maxAgeMs: number): Promise<Response>;
  /** Drop the pages a run changed; returns how many were dropped. */
  purge(request: PurgeRequest): number;
}

function tagsOf(response: Response): string[] {
  const header = response.headers.get("cache-tag");
  if (header === null) return [];
  return header
    .split(",")
    .map((t) => t.trim())
    .filter((t) => t !== "");
}

export function createPageCache(now: () => number = () => Date.now()): PageCache {
  const entries = new Map<string, Entry>();
  const sweep = (maxAgeMs: number) => {
    const t = now();
    for (const [key, entry] of entries) {
      if (t - entry.storedAt >= maxAgeMs) entries.delete(key);
    }
  };
  return {
    get(key, maxAgeMs) {
      const entry = entries.get(key);
      if (entry === undefined) return null;
      if (now() - entry.storedAt >= maxAgeMs) {
        entries.delete(key);
        return null;
      }
      return new Response(entry.body, { status: 200, headers: entry.headers });
    },
    async put(key, response, maxAgeMs) {
      if (response.status !== 200 || maxAgeMs <= 0) return response;
      const body = await response.text();
      const headers = [...response.headers.entries()];
      sweep(maxAgeMs);
      entries.set(key, { body, headers, tags: tagsOf(response), storedAt: now() });
      return new Response(body, { status: 200, headers });
    },
    purge(request) {
      const dropped = new Set([BOARD_TAG, ...request.topicIds.map(topicTag)]);
      let purged = 0;
      for (const [key, entry] of entries) {
        if (entry.tags.some((t) => dropped.has(t))) {
          entries.delete(key);
          purged++;
        }
      }
      return purged;
    },
  };
}
