/**
 * The local adapter for bd-web (ADR 0018): Bun's HTTP server around the same
 * site core that runs on Cloudflare. The site only reads. It also serves
 * `/_catalog` (#258), which the Cloudflare adapter does not have.
 *
 * With a `dataDir` it reads the pipeline's content database there, opened
 * read-only on a request, never made, and kept until `stop()` (ADR 0021,
 * section 7): the placeholder while the pipeline has not made the file.
 */
import { readOnlyContent } from "@bd/db/bun";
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
import { withBaseline } from "../core/site.ts";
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
  /** The pipeline's data folder; the site reads its content database. None: the placeholder. */
  dataDir?: string;
  /** The pipeline's share cards (#129), called in process. None: the site has no cards. */
  cards?: ShareCards;
  /**
   * The pipeline's desk actions (#74), called in process. None: the desk
   * opens for this machine but password sign-in is refused.
   */
  desk?: DeskActions;
  /** The pipeline's Mail tab actions (#156), called in process. None: the tab says mail is not set up. */
  deskMail?: DeskMail;
  /**
   * The pipeline's subscription flow (#81), called in process. None: the
   * subscribe form answers that it could not save.
   */
  subscriptions?: Subscriptions;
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
  const content = options.dataDir === undefined ? null : readOnlyContent(options.dataDir);
  const data =
    content === null ? undefined : { db: () => content.open(), clock: { now: Date.now }, log };
  const server = Bun.serve({
    port: options.port,
    hostname: options.hostname ?? "127.0.0.1",
    fetch: async (request, server) => {
      const file =
        client.serve(request) ?? serveFont(request) ?? serveIcon(request) ?? serveCatalog(request);
      if (file !== null) return withBaseline(await file);
      return handle(
        request,
        options.vars,
        data,
        {
          cards: options.cards ?? null,
          desk: options.desk ?? null,
          deskMail: options.deskMail ?? null,
          subscriptions: options.subscriptions ?? null,
        },
        cache,
        // The socket's address, for the desk's "this machine only" (#74) and
        // the subscribe form's rate limit (#81).
        { address: server.requestIP(request)?.address ?? null },
      );
    },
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
      content?.close();
    },
  };
}
