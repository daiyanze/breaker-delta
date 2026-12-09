/**
 * The static files the landing page's documents ask for, served by the
 * local adapter: `/client/*` built in memory by `@bd/ui/build` when it
 * starts (as the site's `src/local/client.ts`), and `/fonts/*` and
 * `/icons/*` read from the site's folder, `apps/web/public`, which holds
 * the design system's font files and the product's icons. On Cloudflare the
 * build command copies the same files into `apps/landing/public` (ADR 0026,
 * `scripts/write-assets.ts`).
 */
import { join, normalize, resolve, sep } from "node:path";
import { buildClient, type ClientFile } from "@bd/ui/build";

/** The site's static folder: its fonts and icons. */
export const SITE_PUBLIC = resolve(import.meta.dir, "../../../web/public");

const TYPES: Readonly<Record<string, string>> = {
  woff2: "font/woff2",
  css: "text/css; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  webmanifest: "application/manifest+json",
};

export interface Files {
  /** The file at the request's path, or null when the path is not a static file's. */
  serve(request: Request): Promise<Response> | null;
}

export function localFiles(
  load: () => Promise<readonly ClientFile[]> = buildClient,
  siteDir: string = SITE_PUBLIC,
): Files {
  const client = load().then((list) => new Map(list.map((file) => [file.path, file] as const)));
  return {
    serve(request) {
      const { pathname } = new URL(request.url);
      if (pathname.startsWith("/client/")) {
        return client.then((map) => {
          const file = map.get(pathname.slice("/client/".length));
          if (file === undefined) return notFound();
          return new Response(file.body, {
            headers: { "content-type": file.type, "cache-control": "no-cache" },
          });
        });
      }
      if (pathname.startsWith("/fonts/") || pathname.startsWith("/icons/")) {
        return fromSite(siteDir, pathname);
      }
      return null;
    },
  };
}

async function fromSite(siteDir: string, pathname: string): Promise<Response> {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return notFound(); // a malformed escape (`%E0%A4%A`)
  }
  if (decoded.includes("\0")) return notFound();
  const path = normalize(join(siteDir, decoded));
  // Never outside the site's folder (`/fonts/../../…`).
  if (!path.startsWith(siteDir + sep)) return notFound();
  const file = Bun.file(path);
  if (!(await file.exists())) return notFound();
  const type = TYPES[path.split(".").pop() ?? ""] ?? "application/octet-stream";
  return new Response(file, {
    headers: { "content-type": type, "cache-control": "public, max-age=86400" },
  });
}

const notFound = () =>
  new Response("not found\n", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
