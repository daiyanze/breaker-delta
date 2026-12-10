/**
 * The landing page's core (ADR 0026, ADR 0018): standard Web APIs only, the
 * same on Bun and on Cloudflare. It binds no database. Every answer carries
 * the baseline headers.
 */
import { renderDocument } from "@bd/ui/runtime";
import { type Beat, liveBeats } from "./beats.ts";
import { ROBOTS_PATH, SITEMAP_PATH, serveRobots, serveSitemap } from "./files.ts";
import { withBaseline } from "./headers.ts";
import { locate } from "./languages.ts";
import type { Background, BoardReader } from "./live.ts";
import { notFoundPage } from "./pages/not-found.tsx";
import { beatRedirect, redirectTo } from "./redirects.ts";
import { type LiveBeat, match } from "./routes.ts";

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
  return {
    async fetch(request, background) {
      const res = withBaseline(await answer(request, live, () => boards(background)));
      // HEAD gets the headers of GET and no body, for every answer.
      return request.method === "HEAD" ? new Response(null, res) : res;
    },
  };
}

async function answer(
  request: Request,
  beat: Beat,
  boards: () => Promise<LiveBeat[]>,
): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === "/health") return Response.json({ ok: true });
  const moved = beatRedirect(url, beat.origin);
  if (moved !== null) return redirectTo(moved, request.method);
  if (request.method !== "GET" && request.method !== "HEAD")
    return text("method not allowed\n", 405);
  if (url.pathname === SITEMAP_PATH) return serveSitemap(url);
  if (url.pathname === ROBOTS_PATH) return serveRobots(url);
  const at = locate(url.pathname);
  if (at.kind === "redirect") {
    return new Response(null, { status: 301, headers: { location: at.location + url.search } });
  }
  const route = match(at.path);
  const document =
    route === null
      ? notFoundPage(at.lang)
      : route.handle({ lang: at.lang, origin: url.origin, beat, live: await boards() });
  const html = renderDocument(document);
  return new Response(html, {
    status: route === null ? 404 : 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
  });
}
