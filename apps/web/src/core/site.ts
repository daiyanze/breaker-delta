/**
 * The site's app core (ADR 0018): standard Web APIs and the read contracts
 * only, so it runs on Bun and on Cloudflare alike. Rule that stays: the site
 * only reads. See CLAUDE.md.
 *
 * The pages are rendered from whatever `ReadQueries` the adapter's query
 * layer gives: the content database's (`src/queries`) or the fixtures'
 * (`select.ts` chooses, ADR 0021), and the placeholder when it gives none.
 * Pages are Preact components in `pages/`; the route table is `routes.ts`.
 * Each enabled language has its own pages (#107): `languages.ts` reads the
 * language from the path and sends a visitor by their browser's language.
 */
import type { ReadQueries } from "@bd/contracts";
import type { ShareCards } from "@bd/ports";
import { isCardPath, serveCard } from "./cards.ts";
import { isRootFile, serveFile } from "./files.ts";
import {
  hasLanguage,
  isArrival,
  isSitePath,
  locate,
  pathIn,
  preferredLanguage,
  VARY,
} from "./languages.ts";
import { placeholderPage } from "./pages/placeholder.tsx";
import { match, ROUTES, respond } from "./routes.ts";

export { frontPage } from "./pages/front.tsx";
export { placeholderPage } from "./pages/placeholder.tsx";
export type { Route, RouteContext, RouteResult } from "./routes.ts";

/**
 * Pick the query layer per request. Null means "no query layer configured":
 * the placeholder page is served.
 */
export type QueryLayer = (request: Request) => ReadQueries | null;

export interface Site {
  fetch(request: Request): Promise<Response>;
}

const notFound = () => new Response("not found", { status: 404 });

/**
 * A redirect to a path on this site; `vary` when where it goes depends on
 * the request's headers. Anything that is not a same-origin path (`//host`,
 * `/\host`) is a 404, never a `Location`.
 */
function redirect(location: string, vary: boolean): Response {
  if (!isSitePath(location)) return notFound();
  const headers: Record<string, string> = { location };
  if (vary) headers.vary = VARY;
  return new Response(null, { status: 302, headers });
}

export interface SiteOptions {
  /** Draws the share cards (#129); none where there is no pipeline to ask. */
  cards?: ShareCards | null;
  /** The query layer is the fixtures' (`select.ts`): the front page says so. */
  fixtures?: boolean;
}

/**
 * A path that starts with no language, matches no route and names no file
 * of the site (#67) is its own page path: 404 before the query layer is
 * asked for, so no database is opened for it.
 */
function isNowhere(url: URL): boolean {
  const path = url.pathname;
  return (
    !hasLanguage(path) && !isRootFile(path) && !isCardPath(path) && match(ROUTES, url) === null
  );
}

export function createSite(queries: QueryLayer, options: SiteOptions = {}): Site {
  const cards = options.cards ?? null;
  const fixtures = options.fixtures ?? false;
  return {
    async fetch(request) {
      const url = new URL(request.url);
      if (url.pathname === "/health") return Response.json({ ok: true });
      if (isNowhere(url)) return notFound();
      const q = queries(request);
      if (q === null) return match(ROUTES, url) === null ? notFound() : respond(placeholderPage());
      const meta = await q.siteMeta();
      if (isCardPath(url.pathname)) return serveCard(url, q, meta, cards);
      const at = locate(url.pathname, meta);
      if (at.kind === "redirect") return redirect(at.location + url.search, false);
      // The feed, the sitemap, robots.txt and llms.txt (#67): never sent to another language.
      const file = serveFile(url, at.path, at.lang, at.prefixed, q, meta);
      if (file !== null) return file;
      // The path is set, not parsed against the request: `//host` stays a path.
      const target = new URL(url);
      target.pathname = at.path;
      const found = match(ROUTES, target);
      if (found === null) return notFound();
      // Only a page without a prefix depends on the browser's language.
      const varies = !at.prefixed && meta.languages.length > 1;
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
      const res = respond(await found.route.handle(ctx));
      if (!varies) return res;
      const headers = new Headers(res.headers);
      headers.set("vary", VARY);
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    },
  };
}
