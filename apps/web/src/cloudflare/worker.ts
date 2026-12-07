/** Cloudflare adapter for bd-web (ADR 0018). */
import { WorkerEntrypoint } from "cloudflare:workers";
import { d1Database } from "@bd/db/d1";
import type {
  DeskActions,
  DeskMail,
  PurgeRequest,
  PurgeResult,
  ShareCards,
  SiteCache,
  Subscriptions,
} from "@bd/ports";
import { createPageCache } from "../core/cache.ts";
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
  /**
   * The desk's actions (#74): RPC over the service binding to bd-pipeline's
   * `DeskEntrypoint`, which writes and audits every one. Previews do not
   * bind it; there password sign-in is refused.
   */
  DESK?: DeskActions & DeskMail;
  /**
   * The mailing list (#81, #82): RPC over the service binding to
   * bd-pipeline's `SubscriptionsEntrypoint`. Previews do not bind it; the
   * subscribe form is then refused.
   */
  SUBSCRIPTIONS?: Subscriptions;
}

/**
 * The page cache (#70), one per isolate. A purge empties the isolate it
 * lands in; in any other, a page is served for `siteCacheSeconds` at most.
 */
const cache = createPageCache();

/**
 * The `SiteCache` port for bd-pipeline's publish step (#35). A named
 * entrypoint, not a route: only a Worker with a service binding to it
 * (`entrypoint: "SiteCacheEntrypoint"`) can call it; the public URL cannot.
 */
export class SiteCacheEntrypoint extends WorkerEntrypoint<Env> implements SiteCache {
  purge(request: PurgeRequest): Promise<PurgeResult> {
    return purgeCaches(cache, request);
  }
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    const db = env.DB;
    const data =
      db === undefined ? undefined : { db: () => d1Database(db), clock: { now: Date.now } };
    // No client address: "this machine only" lets nobody in on Cloudflare.
    return handle(
      request,
      env,
      data,
      {
        cards: env.CARDS ?? null,
        desk: env.DESK ?? null,
        deskMail: env.DESK ?? null,
        subscriptions: env.SUBSCRIPTIONS ?? null,
      },
      cache,
    );
  },
} satisfies ExportedHandler<Env>;
