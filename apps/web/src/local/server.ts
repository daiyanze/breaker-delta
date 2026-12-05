/**
 * The local adapter for bd-web (ADR 0018): Bun's HTTP server around the same
 * site core that runs on Cloudflare. The site only reads. It also serves
 * `/_catalog` (#258), which the Cloudflare adapter does not have.
 */
import type { PurgeRequest, PurgeResult, ShareCards, SiteCache } from "@bd/ports";
import { createPageCache } from "../core/cache.ts";
import { purgeCaches } from "../core/purge.ts";
import { handle, type SiteVars } from "../select.ts";
import { serveCatalog } from "./catalog.tsx";
import { clientServer } from "./client.ts";
import { serveFont } from "./fonts.ts";
import { serveIcon } from "./icons.ts";

export interface LocalSiteOptions {
  /** 0 picks a free port. */
  port: number;
  /** Localhost only unless the owner says otherwise. */
  hostname?: string;
  vars: SiteVars;
  /** The pipeline's share cards (#129), called in process. None: the site has no cards. */
  cards?: ShareCards;
  log?: (line: string) => void;
}

/**
 * `purge` is the `SiteCache` port the local pipeline calls in process
 * (#35): no HTTP route, so nothing else on the machine can call it.
 */
export interface LocalSite extends SiteCache {
  url: string;
  stop(): Promise<void>;
}

export function startSite(options: LocalSiteOptions): LocalSite {
  const log = options.log ?? ((line: string) => console.log(line));
  const client = clientServer();
  // One page cache for the site's life; `purge` empties it (#70).
  const cache = createPageCache();
  const server = Bun.serve({
    port: options.port,
    hostname: options.hostname ?? "127.0.0.1",
    fetch: (request) =>
      client.serve(request) ??
      serveFont(request) ??
      serveIcon(request) ??
      serveCatalog(request) ??
      handle(request, options.vars, options.cards ?? null, cache),
  });
  return {
    url: `http://${server.hostname}:${server.port}`,
    async purge(request: PurgeRequest): Promise<PurgeResult> {
      const result = await purgeCaches(cache, request);
      // Ids and counts only (invariant 6).
      log(
        `[site] purge ${request.slot}: ${request.topicIds.length} topics, ${result.purged} dropped`,
      );
      return result;
    },
    async stop() {
      await server.stop();
    },
  };
}
