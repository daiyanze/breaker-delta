/**
 * The site's cache purge, called by the pipeline's publish step (#35) through
 * the `SiteCache` port: in process locally, RPC over the service binding on
 * Cloudflare (`SiteCacheEntrypoint` in `src/cloudflare/worker.ts`).
 *
 * The site caches nothing yet (#70), so there is nothing to drop and
 * `purged` is 0. When pages are cached (M3), this drops the front page, the
 * edition pages (`/edition/<slot>`, #116: each holds the newsstand) and
 * the pages of `topicIds`. It never writes the content database: the site
 * only reads it (invariant 7), through a read-only handle locally and
 * through `readOnly` in `src/queries/context.ts` on D1, whose binding has
 * no read-only form (ADR 0021, section 7).
 */
import type { PurgeRequest, PurgeResult } from "@bd/ports";

export async function purgeCaches(_request: PurgeRequest): Promise<PurgeResult> {
  return { purged: 0 };
}
