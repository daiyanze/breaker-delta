/**
 * The live figures on Cloudflare (ADR 0026, section 4): each beat's site is
 * reached over the service binding its entry names (`bindings.site`), and a
 * board is kept in the edge cache (a named cache, `caches.open`) for the time the core
 * gives. A missing binding means no figures, not an error.
 */
import { type Edition, EditionSchema } from "@bd/contracts";
import type { Beat } from "../core/beats.ts";
import { type BoardCache, type BoardReader, createBoardReader } from "../core/live.ts";

/** The Worker's bindings, by name: each a service binding to a beat's `bd-web`. */
export type SiteBindings = Readonly<Record<string, Fetcher | undefined>>;

/** The edge cache's key for a beat's board: on no real host, so no request can reach it. */
const keyOf = (slug: string) => `https://landing-board.invalid/${encodeURIComponent(slug)}`;

export function edgeBoardCache(open: () => Promise<Cache>): BoardCache {
  return {
    async get(slug) {
      const hit = await (await open()).match(keyOf(slug));
      if (hit === undefined) return undefined;
      const kept: unknown = await hit.json();
      if (kept === null) return null;
      // A board kept by an older deploy is checked against today's schema; refused, it is a miss.
      const parsed = EditionSchema.safeParse(kept);
      return parsed.success ? (parsed.data as Edition) : undefined;
    },
    async put(slug, board, ttlMs) {
      await (await open()).put(
        keyOf(slug),
        Response.json(board, {
          headers: { "cache-control": `public, max-age=${Math.floor(ttlMs / 1000)}` },
        }),
      );
    },
  };
}

export function cloudflareBoards(env: SiteBindings, open: () => Promise<Cache>): BoardReader {
  return createBoardReader({
    reach: (beat: Beat) => {
      const site = env[beat.bindings.site];
      return site === undefined ? null : (request) => site.fetch(request);
    },
    cache: edgeBoardCache(open),
    log: (line) => console.log(line),
  });
}
