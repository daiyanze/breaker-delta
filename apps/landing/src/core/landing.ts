/**
 * The landing page's core (ADR 0026, ADR 0018): standard Web APIs only, the
 * same on Bun and on Cloudflare. It binds no database. Every answer carries
 * the baseline headers.
 */
import { renderDocument } from "@bd/ui/runtime";
import type { Beat } from "./beats.ts";
import { withBaseline } from "./headers.ts";
import type { BoardReader } from "./live.ts";
import { match } from "./routes.ts";

export interface Landing {
  fetch(request: Request): Promise<Response>;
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
