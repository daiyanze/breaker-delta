/**
 * The landing page's core (ADR 0026, ADR 0018): standard Web APIs only, the
 * same on Bun and on Cloudflare. It binds no database. Every answer carries
 * the baseline headers.
 */
import type { Language } from "@bd/contracts";
import { renderDocument } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { type Beat, liveBeats } from "./beats.ts";
import {
  AI_CATALOG_PATH,
  LLMS_PATH,
  ROBOTS_PATH,
  SITEMAP_PATH,
  serveAiCatalog,
  serveLlms,
  serveRobots,
  serveSitemap,
} from "./files.ts";
import { withBaseline } from "./headers.ts";
import { locate } from "./languages.ts";
import type { Background, BoardReader } from "./live.ts";
import { notFoundPage } from "./pages/not-found.tsx";
import { beatRedirect, redirectTo } from "./redirects.ts";
import { type LiveBeat, match } from "./routes.ts";
import { SIGNUP_PATH, type SignupResult, type Subscribe, signup } from "./subscribe.ts";

export interface Landing {
  /** `background` runs work after the answer (the Worker's `waitUntil`); without it, before. */
  fetch(request: Request, background?: Background): Promise<Response>;
}

/** The beats the page lists and links to (`beats.ts`), checked. */
export interface LandingOptions {
  beats: readonly Beat[];
  /**
   * Each live beat's board, for the beat directory's figures (#485). Absent,
   * no figures: the page renders without them (ADR 0026, section 4).
   */
  boards?: BoardReader;
  /**
   * How the footer's form reaches a beat's pipeline (#487). Absent, a post
   * is answered "could not save" (503).
   */
  subscribe?: Subscribe;
  /** The clock, epoch ms: the copyright year and the form's render time. */
  now?: () => number;
}

const text = (body: string, status: number) =>
  new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

export function createLanding(options: LandingOptions): Landing {
  // `parseBeats` keeps a live beat in every list; a list that skipped it
  // fails here, at start, not as a front page that answers 404. The old
  // addresses and the first screen's button go to the first live beat.
  const all = liveBeats(options.beats);
  const live = all[0];
  if (live === undefined) throw new Error("createLanding: no live beat (parseBeats the list)");
  const read = options.boards;
  // Each live beat with its board, read in parallel; with no reader, none.
  const boards = (later: Background | undefined): Promise<LiveBeat[]> =>
    Promise.all(
      all.map(async (beat) => ({
        beat,
        board: read === undefined ? null : await read(beat, later),
      })),
    );
  const site: Site = {
    beat: live,
    beats: options.beats,
    now: options.now ?? (() => Date.now()),
    ...(options.subscribe === undefined ? {} : { subscribe: options.subscribe }),
  };
  return {
    async fetch(request, background) {
      const res = withBaseline(await answer(request, site, () => boards(background)));
      // HEAD gets the headers of GET and no body, for every answer.
      return request.method === "HEAD" ? new Response(null, res) : res;
    },
  };
}

/** What every answer may need: the first live beat, the list, the clock and the form's way out. */
interface Site {
  beat: Beat;
  beats: readonly Beat[];
  now: () => number;
  subscribe?: Subscribe;
}

async function answer(
  request: Request,
  site: Site,
  boards: () => Promise<LiveBeat[]>,
): Promise<Response> {
  const { beat } = site;
  const url = new URL(request.url);
  if (url.pathname === "/health") return Response.json({ ok: true });
  const moved = beatRedirect(url, beat.origin);
  if (moved !== null) return redirectTo(moved, request.method);
  const posted = locate(url.pathname);
  if (request.method === "POST" && posted.kind === "page" && posted.path === SIGNUP_PATH) {
    const result = await signup(request, posted.lang, site.beats, site.subscribe);
    if (result instanceof Response) return noStore(result);
    return noStore(page(url, posted.lang, site, await boards(), result, result.status));
  }
  if (request.method !== "GET" && request.method !== "HEAD")
    return text("method not allowed\n", 405);
  if (url.pathname === SITEMAP_PATH) return serveSitemap(url);
  if (url.pathname === ROBOTS_PATH) return serveRobots(url);
  if (url.pathname === LLMS_PATH) return serveLlms(url, site.beats);
  if (url.pathname === AI_CATALOG_PATH) return serveAiCatalog(url, site.beats);
  const at = locate(url.pathname);
  if (at.kind === "redirect") {
    return new Response(null, { status: 301, headers: { location: at.location + url.search } });
  }
  if (match(at.path) === null) return html(notFoundPage(at.lang), 404);
  return page(url, at.lang, site, await boards(), undefined, 200, at.path);
}

const html = (document: VNode, status: number) =>
  new Response(renderDocument(document), {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
  });

/** The page at `path` (the front page for a post of the form), with the form's answer when there is one. */
function page(
  url: URL,
  lang: Language,
  site: Site,
  live: LiveBeat[],
  result: SignupResult | undefined,
  status: number,
  path = "/",
): Response {
  const route = match(path);
  if (route === null) return html(notFoundPage(lang), 404);
  return html(
    route.handle({
      lang,
      origin: url.origin,
      beat: site.beat,
      live,
      beats: site.beats,
      now: site.now(),
      ...(result === undefined ? {} : { result }),
    }),
    status,
  );
}

/** One reader's answer: never indexed, never cached (as the site's, `subscribe.ts`). */
function noStore(res: Response): Response {
  const headers = new Headers(res.headers);
  headers.set("x-robots-tag", "noindex");
  headers.set("cache-control", "private, no-store");
  return new Response(res.body, { status: res.status, headers });
}
