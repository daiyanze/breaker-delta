/**
 * The site's cache purge, called by the pipeline's publish steps (#35, #70)
 * through the `SiteCache` port: in process locally, RPC over the service
 * binding on Cloudflare (`SiteCacheEntrypoint` in `src/cloudflare/worker.ts`).
 *
 * It drops the pages the page cache (`cache.ts`) holds that are tagged
 * `board` or with one of `topicIds`: every page is tagged `board`, so the
 * front page, the edition pages (`/edition/<slot>`, #116: each holds the
 * newsstand) and the topic pages all go. It never writes the content
 * database: the site only reads it (invariant 7), through a read-only handle
 * locally and through `readOnly` in `packages/queries/src/context.ts` on D1, whose
 * binding has no read-only form (ADR 0021, section 7).
 */
import type { PurgeRequest, PurgeResult } from "@bd/ports";
import type { PageCache } from "./cache.ts";

export async function purgeCaches(cache: PageCache, request: PurgeRequest): Promise<PurgeResult> {
  return { purged: cache.purge(request) };
}
