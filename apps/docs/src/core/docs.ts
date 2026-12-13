/**
 * The docs' core (ADR 0028, ADR 0018): standard Web APIs only, the same on
 * Bun and on Cloudflare. No database, no binding. Every answer carries the
 * baseline headers; pages are cached at the edge for an hour (section 6).
 */
import { renderDocument } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { PAGES } from "./content.gen.ts";
import { allPaths, type DocPage, findPage } from "./content.ts";
import { ROBOTS_PATH, SITEMAP_PATH, serveRobots, serveSitemap } from "./files.ts";
import { withBaseline } from "./headers.ts";
import { locate } from "./languages.ts";
import { docPage, notFoundPage, searchPage } from "./pages.tsx";
import { SEARCH_PATH } from "./search.ts";

export interface Docs {
  fetch(request: Request): Promise<Response>;
}

/** An hour at the edge and in the browser (ADR 0028, section 6). */
export const PAGE_CACHE = "public, max-age=3600";

export function createDocs(pages: readonly DocPage[] = PAGES): Docs {
  return {
    async fetch(request) {
      const res = withBaseline(answer(request, pages));
      // HEAD gets the headers of GET and no body.
      return request.method === "HEAD" ? new Response(null, res) : res;
    },
  };
}

const html = (document: VNode, status: number, cache: string) =>
  new Response(renderDocument(document), {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": cache },
  });

function answer(request: Request, pages: readonly DocPage[]): Response {
  const url = new URL(request.url);
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("method not allowed\n", {
      status: 405,
      headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" },
    });
  }
  if (url.pathname === "/health") return Response.json({ ok: true });
  if (url.pathname === SITEMAP_PATH) return serveSitemap(url, allPaths(pages));
  if (url.pathname === ROBOTS_PATH) return serveRobots(url);
  const at = locate(url.pathname);
  if (at.kind === "redirect") {
    return new Response(null, { status: 301, headers: { location: at.location + url.search } });
  }
  if (at.path === SEARCH_PATH) {
    // A query longer than this is no one's search; it is cut, not refused.
    const query = (url.searchParams.get("q") ?? "").slice(0, 200);
    return html(searchPage(at.lang, query, url.origin, pages), 200, PAGE_CACHE);
  }
  const found = findPage(at.lang, at.path, pages);
  if (found === null) return html(notFoundPage(at.lang), 404, "no-cache");
  return html(docPage(found.page, at.lang, found.translated, url.origin, pages), 200, PAGE_CACHE);
}
