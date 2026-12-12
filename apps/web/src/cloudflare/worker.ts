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
import { BOARD_TAG, createPageCache, topicTag } from "../core/cache.ts";
import { purgeCaches } from "../core/purge.ts";
import { handle, type SharedCache, type SiteVars } from "../select.ts";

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
 * Pages the shared cache answers (ADR 0027) skip it.
 */
const cache = createPageCache();

/** What the public entrypoint and the purge need of the cached one (ADR 0027). */
interface CachedPages {
  fetch(request: Request): Promise<Response>;
  purge(request: PurgeRequest): Promise<void>;
}

/** The loopback binding to `PagesEntrypoint` (`ctx.exports`, flag `enable_ctx_exports`). */
function pagesOf(ctx: ExecutionContext | undefined, origin?: string): CachedPages | null {
  const exports = ctx?.exports as unknown as Record<string, unknown> | undefined;
  const pages = exports?.PagesEntrypoint as
    | (CachedPages & ((options: { props: { origin: string } }) => CachedPages))
    | undefined;
  if (pages === undefined) return null;
  return origin === undefined ? pages : pages({ props: { origin } });
}

/** The tags a purge drops (`purge.ts`, `cache.ts`): every page is tagged `board`. */
function tagsOf(request: PurgeRequest): string[] {
  return [BOARD_TAG, ...request.topicIds.map(topicTag)];
}

/**
 * The shared cache in front of the site (ADR 0027): Workers Cache, on this
 * entrypoint only (`exports` in `wrangler.jsonc`). The public entrypoint
 * forwards a page request here, its headers dropped, once it has decided
 * that no redirect is due; the page comes back with the `Cache-Control`
 * `siteSharedCacheSeconds` allows, and the cache keeps it per origin (the
 * `origin` prop is part of the key) until a purge by tag or that age. It
 * reads no page cache of its own: a page held in an isolate after a purge
 * would go back into the shared cache.
 */
export class PagesEntrypoint extends WorkerEntrypoint<Env> {
  override fetch(request: Request): Promise<Response> {
    const env = this.env;
    const db = env.DB;
    const data =
      db === undefined ? undefined : { db: () => d1Database(db), clock: { now: Date.now } };
    return handle(
      request,
      env,
      data,
      { cards: env.CARDS ?? null, desk: null, subscriptions: null },
      null,
      { address: null },
      { shared: true },
    );
  }

  /**
   * Drops what a run or a desk write changed, in every location (tags only
   * reach this entrypoint's cache). Fails loudly when Cloudflare refuses
   * the purge (it answers `success: false`, rate limits included, rather
   * than throwing): pages would otherwise stay stale with no sign of it.
   * With no `ctx.cache` (workerd under `wrangler dev`, the `cloudflare` CI
   * job) nothing is cached in front of this entrypoint, so there is nothing
   * to drop.
   */
  async purge(request: PurgeRequest): Promise<void> {
    const shared = this.ctx.cache;
    if (shared === undefined) return;
    const result = await shared.purge({ tags: tagsOf(request) });
    if (!result.success) {
      const codes = result.errors.map((e) => e.code).join(",");
      throw new Error(`Workers Cache refused the purge${codes === "" ? "" : ` (${codes})`}`);
    }
  }
}

/**
 * The `SiteCache` port for bd-pipeline's publish step (#35). A named
 * entrypoint, not a route: only a Worker with a service binding to it
 * (`entrypoint: "SiteCacheEntrypoint"`) can call it; the public URL cannot.
 * It empties this isolate's page cache and purges the shared cache. A
 * shared purge that fails is logged and rethrown, after the isolate's cache
 * is emptied, so the caller sees it: the publish step fails the run (and
 * retries it), a correction reports `purged: false` (ADR 0027).
 */
export class SiteCacheEntrypoint extends WorkerEntrypoint<Env> implements SiteCache {
  async purge(request: PurgeRequest): Promise<PurgeResult> {
    const result = await purgeCaches(cache, request);
    try {
      await pagesOf(this.ctx)?.purge(request);
    } catch (error) {
      // Its kind only. Unpurged pages age out (`siteSharedCacheSeconds`).
      console.error(
        `[site] shared cache purge failed: ${error instanceof Error ? error.name : "error"}`,
      );
      throw error;
    }
    return result;
  }
}

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const db = env.DB;
    const data =
      db === undefined ? undefined : { db: () => d1Database(db), clock: { now: Date.now } };
    // A page request goes to the shared cache with no header of the reader's:
    // no cookie, no language, as if followed from the site's own page.
    // With no loopback (a test, a runtime without ctx.exports) there is no
    // shared cache and every page is rendered here.
    const sharedCache: SharedCache =
      pagesOf(ctx) === null
        ? {}
        : {
            forward: (url) => {
              const pages = pagesOf(ctx, url.origin);
              if (pages === null) return Promise.reject(new Error("no PagesEntrypoint"));
              // `manual`: a page's own redirect (an old or merged topic's
              // slug, 301) goes back to the reader as it is. A binding's
              // fetch follows it by default, which served the page under
              // the old address with 200.
              return pages.fetch(
                new Request(url, {
                  headers: { "sec-fetch-site": "same-origin" },
                  redirect: "manual",
                }),
              );
            },
          };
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
      { address: null },
      sharedCache,
    );
  },
} satisfies ExportedHandler<Env>;
