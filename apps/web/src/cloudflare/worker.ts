/** Cloudflare adapter for bd-web (ADR 0018). */
import { WorkerEntrypoint } from "cloudflare:workers";
import { d1Database } from "@bd/db/d1";
import type { PurgeRequest, PurgeResult, ShareCards, SiteCache } from "@bd/ports";
import { purgeCaches } from "../core/purge.ts";
import { handle, type SiteVars } from "../select.ts";

export interface Env extends SiteVars {
  /**
   * The content database (`bd-content`), read only: D1 has no read-only
   * binding, so `readOnly` in the query layer refuses writes (ADR 0021).
   * Previews do not bind it yet (#248); the site then serves the placeholder.
   */
  DB?: D1Database;
  /**
   * Share cards (#129): RPC over the service binding to bd-pipeline's
   * `ShareCardsEntrypoint`, used as the `ShareCards` port as it is. Previews
   * do not bind it; the site then has no cards.
   */
  CARDS?: ShareCards;
}

/**
 * The `SiteCache` port for bd-pipeline's publish step (#35). A named
 * entrypoint, not a route: only a Worker with a service binding to it
 * (`entrypoint: "SiteCacheEntrypoint"`) can call it; the public URL cannot.
 */
export class SiteCacheEntrypoint extends WorkerEntrypoint<Env> implements SiteCache {
  purge(request: PurgeRequest): Promise<PurgeResult> {
    return purgeCaches(request);
  }
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    const db = env.DB;
    const data =
      db === undefined ? undefined : { db: () => d1Database(db), clock: { now: Date.now } };
    return handle(request, env, data, env.CARDS ?? null);
  },
} satisfies ExportedHandler<Env>;
