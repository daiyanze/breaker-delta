/** Cloudflare adapter for bd-web (ADR 0018). */
import { WorkerEntrypoint } from "cloudflare:workers";
import type { DeskActions, PurgeRequest, PurgeResult, ShareCards, SiteCache } from "@bd/ports";
import { purgeCaches } from "../core/purge.ts";
import { handle, type SiteVars } from "../select.ts";

export interface Env extends SiteVars {
  /**
   * Share cards (#129): RPC over the service binding to bd-pipeline's
   * `ShareCardsEntrypoint`, used as the `ShareCards` port as it is. Previews
   * do not bind it; the site then has no cards.
   */
  CARDS?: ShareCards;
  /**
   * The desk's actions (#74): RPC over the service binding to bd-pipeline's
   * `DeskEntrypoint`, which writes and audits every one. Previews do not
   * bind it; there password sign-in is refused.
   */
  DESK?: DeskActions;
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
    // No client address: "this machine only" lets nobody in on Cloudflare.
    return handle(request, env, { cards: env.CARDS ?? null, desk: env.DESK ?? null });
  },
} satisfies ExportedHandler<Env>;
