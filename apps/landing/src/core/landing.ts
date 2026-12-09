/**
 * The landing page's core (ADR 0026, ADR 0018): standard Web APIs only, the
 * same on Bun and on Cloudflare. It binds no database. Every answer carries
 * the baseline headers.
 */
import { renderDocument } from "@bd/ui/runtime";
import { type Beat, liveBeats } from "./beats.ts";
import { withBaseline } from "./headers.ts";
import { beatRedirect, redirectTo } from "./redirects.ts";
import { match } from "./routes.ts";

export interface Landing {
  fetch(request: Request): Promise<Response>;
}

/** The beats the page lists and links to (`beats.ts`), checked. */
export interface LandingOptions {
  beats: readonly Beat[];
}

const text = (body: string, status: number) =>
  new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

export function createLanding(options: LandingOptions): Landing {
  // `parseBeats` keeps a live beat in every list; the old addresses go to the first.
  const live = liveBeats(options.beats)[0];
  return {
    async fetch(request) {
      return withBaseline(await answer(request, live?.origin ?? null));
    },
  };
}

async function answer(request: Request, beatOrigin: string | null): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === "/health") return Response.json({ ok: true });
  const moved = beatOrigin === null ? null : beatRedirect(url, beatOrigin);
  if (moved !== null) return redirectTo(moved, request.method);
  if (request.method !== "GET" && request.method !== "HEAD")
    return text("method not allowed\n", 405);
  const route = match(url);
  if (route === null) return text("not found\n", 404);
  const html = renderDocument(route.handle());
  return new Response(request.method === "HEAD" ? null : html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
  });
}
