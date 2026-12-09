/**
 * The landing page's core (ADR 0026, ADR 0018): standard Web APIs only, the
 * same on Bun and on Cloudflare. It binds no database. Every answer carries
 * the baseline headers.
 */
import { renderDocument } from "@bd/ui/runtime";
import { withBaseline } from "./headers.ts";
import { match } from "./routes.ts";

export interface Landing {
  fetch(request: Request): Promise<Response>;
}

/** Where the page's links and live figures go: the beat's public origin. */
export interface LandingOptions {
  beatOrigin: string;
}

const text = (body: string, status: number) =>
  new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

export function createLanding(_options: LandingOptions): Landing {
  return {
    async fetch(request) {
      return withBaseline(await answer(request));
    },
  };
}

async function answer(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === "/health") return Response.json({ ok: true });
  if (request.method !== "GET" && request.method !== "HEAD")
    return text("method not allowed\n", 405);
  const route = match(url);
  if (route === null) return text("not found\n", 404);
  const html = renderDocument(route.handle());
  return new Response(request.method === "HEAD" ? null : html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
  });
}
