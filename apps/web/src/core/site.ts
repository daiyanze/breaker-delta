/**
 * The site's app core (ADR 0018): standard Web APIs and the read contracts
 * only, so it runs on Bun and on Cloudflare alike. Rule that stays: the site
 * only reads. See CLAUDE.md.
 *
 * The pages are rendered from whatever `ReadQueries` the adapter's query
 * layer gives: the content database's (`@bd/queries`) or the fixtures'
 * (`select.ts` chooses, ADR 0021), and the placeholder when it gives none.
 * Pages are Preact components in `pages/`; the route table is `routes.ts`.
 * Each enabled language has its own pages (#107): `languages.ts` reads the
 * language from the path and sends a visitor by their browser's language.
 */
import {
  PLAUSIBLE_CLOUD_SCRIPT,
  type ReadQueries,
  type SiteMeta,
  UMAMI_CLOUD_SCRIPT,
} from "@bd/contracts";
import type { ShareCards, Subscriptions } from "@bd/ports";
import { THEME_SCRIPT_HASH } from "@bd/ui/runtime";
import { type ApiOptions, createRateLimiter, isApiPath, overLimit, serveApi } from "./api.ts";
import { BOARD_TAG, type PageCache } from "./cache.ts";
import { isCardPath, serveCard } from "./cards.ts";
import { type Connection, type DeskOptions, isDeskPath, serveDesk } from "./desk/serve.ts";
import { AGENT_LINK_HEADER, isRootFile, serveFile } from "./files.ts";
import {
  hasLanguage,
  isArrival,
  isSitePath,
  locate,
  pathIn,
  preferredLanguage,
  VARY,
} from "./languages.ts";
import { MCP_PATH, SERVER_CARD_PATH, serveMcp, serveServerCard } from "./mcp.ts";
import { oldAddress } from "./old-addresses.ts";
import {
  type FailedContext,
  failedPage,
  notFoundPage,
  tooManySearchesPage,
} from "./pages/failed.tsx";
import { placeholderPage } from "./pages/placeholder.tsx";
import { SEARCH_PATH } from "./pages/search.tsx";
import { match, ROUTES, type RouteResult, respond } from "./routes.ts";
import { isSubscriptionPath, serveSubscription } from "./subscribe.ts";

export type { DeskVars } from "./desk/config.ts";
export type { Connection, DeskOptions } from "./desk/serve.ts";
export { frontPage } from "./pages/front.tsx";
export { placeholderPage } from "./pages/placeholder.tsx";
export type { Route, RouteContext, RouteResult } from "./routes.ts";

/**
 * Pick the query layer per request. Null means "no query layer configured":
 * the placeholder page is served.
 */
export type QueryLayer = (request: Request) => ReadQueries | null;

export interface Site {
  /** `connection`: what the adapter saw on the socket; none on Cloudflare. */
  fetch(request: Request, connection?: Connection): Promise<Response>;
}

const notFound = () => new Response("not found", { status: 404 });

/**
 * A redirect to a path on this site; `vary` when where it goes depends on
 * the request's headers. Anything that is not a same-origin path (`//host`,
 * `/\host`) is a 404, never a `Location`.
 */
function redirect(location: string, vary: boolean, permanent = false): Response {
  if (!isSitePath(location)) return notFound();
  const headers: Record<string, string> = { location };
  if (vary) headers.vary = VARY;
  return new Response(null, { status: permanent ? 301 : 302, headers });
}

/** Tag a page `board`, with the tags its route gave (#70): every page shows the latest run. */
function tagged(result: RouteResult): RouteResult {
  if (result instanceof Response) return result;
  const own = result.headers?.["cache-tag"];
  const tags = own === undefined ? BOARD_TAG : `${BOARD_TAG}, ${own}`;
  return { ...result, headers: { ...result.headers, "cache-tag": tags } };
}

const isHtml = (res: Response) => res.headers.get("content-type")?.startsWith("text/html") === true;

/**
 * The not-found page (#138), with the date strip when the latest edition
 * can be read; without it when that read fails too.
 */
async function missing(ctx: FailedContext, q: ReadQueries): Promise<Response> {
  const edition = await q.edition().catch(() => undefined);
  return respond(notFoundPage(ctx, edition));
}

export interface SiteOptions {
  /** Draws the share cards (#129); none where there is no pipeline to ask. */
  cards?: ShareCards | null;
  /** The query layer is the fixtures' (`select.ts`): the front page says so. */
  fixtures?: boolean;
  /**
   * An error the adapter answers itself (`select.ts`: a database that
   * cannot be read is its plain 500): thrown on, not made into the page
   * that did not load (#138).
   */
  passes?: (error: unknown) => boolean;
  /**
   * The desk's sign-in configuration and the pipeline's desk actions (#74);
   * without it every desk request is refused as if nothing were configured
   * for a machine the site cannot see.
   */
  desk?: DeskOptions;
  /**
   * The pipeline's subscription flow (#81); none where there is no pipeline
   * to ask: the form then answers that it could not save, and every link
   * is not found.
   */
  subscriptions?: Subscriptions | null;
  /**
   * The API's rate limiter (#68): an adapter that makes a site per request
   * passes one that outlives the site.
   */
  api?: ApiOptions;
  /**
   * Keeps rendered pages until the pipeline purges them (#70); none caches
   * nothing. An adapter that makes a site per request passes one that
   * outlives the site.
   */
  cache?: PageCache | null;
  /**
   * What the page is made from besides its path, put first in its cache key
   * (`cache.ts`): which query layer, and a stamp of the settings it read, so
   * a settings change is seen on the next request. Asked after `siteMeta`.
   */
  cacheScope?: () => Promise<string>;
  /**
   * The shared cache in front of the site (ADR 0027), on the public side:
   * a page request (a GET with no query string) that needs no redirect is
   * answered by the cached entrypoint, given the request's URL, instead of
   * being rendered here. Its `Cache-Control` is dropped, so a browser keeps
   * nothing; if it fails, the page is rendered here.
   */
  forward?: (url: URL) => Promise<Response>;
  /**
   * The shared cache's side (ADR 0027): a page says how long the cache may
   * keep it (`siteSharedCacheSeconds`); any other answer, that it may not.
   */
  shared?: boolean;
}

/** `Cache-Control` for the shared cache (ADR 0027): a 200 page for `seconds`, else nothing kept. */
function sharedFor(res: Response, seconds: number): Response {
  const headers = new Headers(res.headers);
  headers.set(
    "cache-control",
    res.status === 200 && seconds > 0 ? `public, max-age=${seconds}` : "no-store",
  );
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/**
 * The subscribe form's bot-check time (#81), as `SubscribeForm` renders it:
 * the hidden field `since`. `test/shared-cache.test.ts` renders the real
 * footer, so a change to that markup fails there (`SubscribeForm.test.tsx`
 * pins the same string).
 */
const SINCE_FIELD = /(<input type="hidden" name="since" value=")\d+(")/g;

/**
 * A page from a cache with the form's `since` set to now (#554): the check
 * measures from when the reader got the page, not from when it was
 * rendered, which on a cached page can be an hour earlier.
 */
async function restamped(res: Response, now: number): Promise<Response> {
  if (res.status !== 200 || !isHtml(res)) return res;
  const text = await res.text();
  const headers = new Headers(res.headers);
  headers.delete("content-length");
  return new Response(text.replace(SINCE_FIELD, `$1${now}$2`), {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

/** A forwarded page as the public side sends it: the browser keeps nothing (ADR 0027). */
function unshared(res: Response): Response {
  const headers = new Headers(res.headers);
  headers.delete("cache-control");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/**
 * A path that starts with no language, matches no route and names no file
 * of the site (#67) is its own page path: 404 before the query layer is
 * asked for, so no database is opened for it.
 */
function isNowhere(url: URL): boolean {
  const path = url.pathname;
  return (
    !hasLanguage(path) &&
    !isRootFile(path) &&
    !isCardPath(path) &&
    !isSubscriptionPath(path) &&
    match(ROUTES, url) === null
  );
}

/**
 * Headers every answer carries unless it set its own (security review,
 * #97): no MIME sniffing, no full URL in the Referer sent to other sites,
 * and no framing by another site (the desk sets `DENY` itself). The local
 * server adds them to static files too. On Cloudflare the static files
 * (fonts, icons, CSS) come from the asset store without them: a
 * `public/_headers` file is refused by `wrangler preview` (code 10021).
 */
export const BASELINE_HEADERS: Readonly<Record<string, string>> = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "SAMEORIGIN",
  "content-security-policy": contentSecurityPolicy(),
};

/**
 * The Content-Security-Policy every answer carries (#411), defence in depth
 * against an escaping mistake. Scripts and styles come from this origin;
 * the one inline script, the theme script, runs by its hash
 * (`THEME_SCRIPT_HASH`), and no inline event handler runs. The page's
 * JSON-LD is a data block, which a CSP does not govern. The visit counters
 * (#155, `pages/analytics.tsx`) are hosted elsewhere, so their hosts are
 * listed; a counter that is off loads nothing from its host. `extra` adds
 * the origin of a counter the operator runs (`counterPolicy`): it may serve
 * its script and take its counts. `images` lets images load from any
 * `https:` host: news images are hotlinked from their publishers while
 * `newsImages` is on (ADR 0031, section 8).
 */
function contentSecurityPolicy(extra: readonly string[] = [], images = false): string {
  // Umami Cloud's script sends to gateway.umami.is (older builds to
  // api-gateway.umami.dev).
  const umami = [
    "https://cloud.umami.is",
    "https://gateway.umami.is",
    "https://api-gateway.umami.dev",
  ];
  const plausible = ["https://plausible.io"];
  const google = [
    "https://www.googletagmanager.com",
    "https://*.google-analytics.com",
    "https://*.analytics.google.com",
  ];
  return [
    "default-src 'self'",
    `script-src 'self' ${THEME_SCRIPT_HASH} ${[umami[0], ...plausible, google[0], ...extra].join(" ")}`,
    "script-src-attr 'none'",
    "style-src 'self'",
    images ? "img-src 'self' data: https:" : `img-src 'self' data: ${google.join(" ")}`,
    "font-src 'self'",
    `connect-src 'self' ${[...umami, ...plausible, ...google, ...extra].join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join("; ");
}

/**
 * A page's CSP when a counter that is on loads its script from an origin
 * the baseline does not list (`umamiScriptUrl`, `plausibleScriptUrl`), or
 * when news images are on (ADR 0031), else null: the baseline's policy
 * stands.
 */
export function counterPolicy(
  meta: Pick<SiteMeta, "analytics" | "counterScripts"> & { newsImages?: boolean },
): string | null {
  const listed = new Set([
    new URL(UMAMI_CLOUD_SCRIPT).origin,
    new URL(PLAUSIBLE_CLOUD_SCRIPT).origin,
  ]);
  const extra = new Set<string>();
  const on = [
    [meta.analytics.umami, meta.counterScripts.umami],
    [meta.analytics.plausible, meta.counterScripts.plausible],
  ] as const;
  for (const [id, script] of on) {
    const origin = new URL(script).origin;
    if (id !== null && !listed.has(origin)) extra.add(origin);
  }
  const images = meta.newsImages === true;
  return extra.size === 0 && !images ? null : contentSecurityPolicy([...extra], images);
}

/** `res` with the page's own CSP when its counters or news images need one (`counterPolicy`). */
function withCounters(
  res: Response,
  meta: Pick<SiteMeta, "analytics" | "counterScripts" | "newsImages">,
) {
  const policy = counterPolicy(meta);
  if (policy === null || !isHtml(res)) return res;
  const headers = new Headers(res.headers);
  headers.set("content-security-policy", policy);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

export function withBaseline(res: Response): Response {
  const headers = new Headers(res.headers);
  for (const [name, value] of Object.entries(BASELINE_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value);
  }
  // The files for agents, for one that reads headers and not the page
  // (AgentReady AR-READ-06).
  if (isHtml(res) && !headers.has("link")) {
    headers.set("link", AGENT_LINK_HEADER);
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

export function createSite(queries: QueryLayer, options: SiteOptions = {}): Site {
  const site = createBareSite(queries, options);
  return {
    async fetch(request, connection) {
      return withBaseline(await site.fetch(request, connection));
    },
  };
}

function createBareSite(queries: QueryLayer, options: SiteOptions): Site {
  const cards = options.cards ?? null;
  const subscriptions = options.subscriptions ?? null;
  const fixtures = options.fixtures ?? false;
  const passes = options.passes ?? (() => false);
  const desk = options.desk ?? { vars: {}, actions: null };
  const api = options.api ?? { limiter: createRateLimiter(() => Date.now()) };
  const cache = options.cache ?? null;
  const cacheScope = options.cacheScope ?? (() => Promise.resolve(""));
  const forward = options.forward ?? null;
  const shared = options.shared === true;
  return {
    async fetch(request, connection = { address: null }) {
      const url = new URL(request.url);
      if (url.pathname === "/health") return Response.json({ ok: true });
      // The desk has no language prefix, and reads from the query layer
      // only the site's time zone, for the time sign-in opens again (#152).
      if (isDeskPath(url.pathname)) {
        const timeZone = async () => {
          try {
            return (await queries(request)?.siteMeta())?.timeZone ?? "UTC";
          } catch {
            return "UTC";
          }
        };
        return serveDesk(request, desk, connection, timeZone);
      }
      // The site's addresses before 1.0 (ADR 0029, item 7), before the API
      // and the 404 for paths no route has: no database is opened for them.
      const old = oldAddress(url.pathname, request.method);
      if (old?.kind === "gone") return new Response("gone", { status: 410 });
      if (old?.kind === "moved" && isSitePath(old.location)) {
        return new Response(null, {
          status: 301,
          headers: { location: old.location + url.search },
        });
      }
      // The API (#68) has no language and no page route: served before the 404 for such paths.
      if (isApiPath(url.pathname)) return serveApi(request, url, queries(request), api);
      // The MCP server (AgentReady AR-ACT-10) and its card: no language, like the API.
      if (url.pathname === MCP_PATH) return serveMcp(request, url, queries(request), api);
      if (url.pathname === SERVER_CARD_PATH) {
        const q = queries(request);
        if (q === null || (request.method !== "GET" && request.method !== "HEAD")) {
          return notFound();
        }
        return serveServerCard(url, await q.siteMeta());
      }
      const bare: FailedContext = { url, lang: "en", meta: null };
      if (isNowhere(url)) return respond(notFoundPage(bare));
      const q = queries(request);
      if (q === null) {
        return respond(match(ROUTES, url) === null ? notFoundPage(bare) : placeholderPage());
      }
      let meta: Awaited<ReturnType<typeof q.siteMeta>>;
      try {
        meta = await q.siteMeta();
      } catch (error) {
        if (passes(error)) throw error;
        console.error("site settings did not load", error);
        return respond(failedPage(bare));
      }
      if (isCardPath(url.pathname)) return serveCard(url, q, meta, cards);
      const at = locate(url.pathname, meta);
      if (at.kind === "redirect") return redirect(at.location + url.search, false, at.permanent);
      // The feed, the sitemap, robots.txt and llms.txt (#67): never sent to another language.
      const file = serveFile(url, at.path, at.lang, at.prefixed, q, meta);
      if (file !== null) return file;
      // The path is set, not parsed against the request: `//host` stays a path.
      const target = new URL(url);
      target.pathname = at.path;
      const failed: FailedContext = { url, lang: at.lang, meta };
      // The subscription routes (#81): never cached, never sent to another language.
      if (isSubscriptionPath(at.path)) {
        try {
          return await serveSubscription({
            ctx: {
              request,
              url,
              params: {},
              lang: at.lang,
              queries: q,
              cards: cards !== null,
              fixtures,
            },
            path: at.path,
            subscriptions,
            connection,
            missing: () => missing(failed, q),
          });
        } catch (error) {
          if (passes(error)) throw error;
          // The error's kind only: a message could hold an address.
          console.error(`${at.path} did not load`, error instanceof Error ? error.name : "error");
          return respond(failedPage(failed));
        }
      }
      const found = match(ROUTES, target);
      if (found === null) return withCounters(await missing(failed, q), meta);
      // Only a page without a prefix depends on the browser's language.
      const varies = !at.prefixed && meta.languages.length > 1;
      // Search reads the database on every request (#410). Past its limit a
      // reader gets a page in their language, not the API's JSON (#419).
      // The shared side's request comes from the public side, which counted
      // the reader already (ADR 0027).
      if (target.pathname === SEARCH_PATH && !shared) {
        const over = await overLimit(request, "search", meta.apiRateLimit, api);
        if (over !== null) {
          const lang =
            varies && isArrival(request)
              ? preferredLanguage(request.headers.get("accept-language"), meta)
              : at.lang;
          // `overLimit` always sets Retry-After.
          const wait = over.headers.get("retry-after") ?? "";
          return respond(tooManySearchesPage({ ...failed, lang }, wait));
        }
      }
      if (varies && isArrival(request)) {
        const wanted = preferredLanguage(request.headers.get("accept-language"), meta);
        if (wanted !== at.lang) return redirect(pathIn(at.path, wanted, meta) + url.search, true);
      }
      const ctx = {
        request,
        url,
        params: found.params,
        lang: at.lang,
        queries: q,
        cards: cards !== null,
        fixtures,
      };
      // A GET with no query string, by scope, origin, language and path
      // (`cache.ts`): a page links to its own origin, so one host's page is
      // never another's, and the scope changes with the settings. The privacy
      // page's date follows the settings' history too (#467), which a return
      // to earlier settings does not change.
      const cacheable = request.method === "GET" && url.search === "";
      let res: Response | null = null;
      // A page from either cache was rendered earlier (#554).
      let cached = false;
      // At 0 the shared cache is off: the page is rendered here, as before.
      if (forward !== null && cacheable && meta.siteSharedCacheSeconds > 0) {
        try {
          res = unshared(await forward(url));
          cached = true;
        } catch (error) {
          // Its kind only; the page is rendered here instead.
          console.error(
            `[site] shared cache failed: ${error instanceof Error ? error.name : "error"}`,
          );
        }
      }
      const key =
        res === null && cache !== null && cacheable
          ? `${await cacheScope()} ${meta.privacyChangedAt ?? "-"} ${url.origin} ${at.lang} ${at.path}`
          : null;
      const maxAgeMs = meta.siteCacheSeconds * 1000;
      if (key !== null) {
        res = cache?.get(key, maxAgeMs) ?? null;
        cached = res !== null;
      }
      if (res === null) {
        try {
          res = respond(tagged(await found.route.handle(ctx)));
        } catch (error) {
          if (passes(error)) throw error;
          console.error(`${at.path} did not load`, error);
          res = respond(failedPage(failed));
        }
        // A page's read that finds nothing (an unknown topic, source or
        // edition) answers a bare 404; the reader gets the not-found page.
        if (res.status === 404 && !isHtml(res)) res = await missing(failed, q);
        // Only a 200 is kept (`cache.ts`).
        if (key !== null && cache !== null) res = await cache.put(key, res, maxAgeMs);
      }
      if (shared) res = sharedFor(res, cacheable ? meta.siteSharedCacheSeconds : 0);
      // The shared side stores the page; the public side hands it out. The
      // mail gate only saves reading pages that have no form; a page kept
      // from before mail went off has a form the pipeline refuses anyway.
      else if (cached && meta.mail.enabled) res = await restamped(res, Date.now());
      res = withCounters(res, meta);
      if (!varies) return res;
      const headers = new Headers(res.headers);
      headers.set("vary", VARY);
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    },
  };
}
