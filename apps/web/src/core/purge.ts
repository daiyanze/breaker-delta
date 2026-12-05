/**
 * The site's cache purge, called by the pipeline's publish steps (#35, #70)
 * through the `SiteCache` port: in process locally, RPC over the service
 * binding on Cloudflare (`SiteCacheEntrypoint` in `src/cloudflare/worker.ts`).
 *
 * It drops the pages the page cache (`cache.ts`) holds that are tagged
 * `board` or with one of `topicIds`. It never writes the content database:
 * the site only reads (invariant 7), and it has no database binding to
 * write to.
 */
import type { PurgeRequest, PurgeResult } from "@bd/ports";
import type { PageCache } from "./cache.ts";

export async function purgeCaches(cache: PageCache, request: PurgeRequest): Promise<PurgeResult> {
  return { purged: cache.purge(request) };
}
