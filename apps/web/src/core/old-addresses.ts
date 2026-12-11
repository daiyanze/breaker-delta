/**
 * The addresses of the site before 1.0 (ADR 0029, item 7). The old site had
 * Chinese at the root and `/en/`, `/ja/` prefixes; its pages had other
 * names. A GET or HEAD for one answers 301 to the v1 page with the same
 * content, or 410 where v1 has nothing of the same shape. An old topic's
 * own address, `/topic/<old slug>`, is the topic route's to answer: its
 * lookup finds the slug in `legacy_slug` (`@bd/queries`, `topic.ts`).
 *
 * The language prefix: `/en/…` goes to the bare path (English is v1's
 * default), any other prefix stays, and the old Chinese root path goes to
 * the bare path, because the same path is a v1 English page.
 *
 * Every path literal here is a first segment the landing page sends to the
 * beat too (`apps/landing/src/core/redirects.ts`, whose test reads this
 * file).
 */
import { LanguageSchema } from "@bd/contracts";
import { TRACK_RECORD_PATH } from "./pages/verdicts.tsx";

/** What an old address answers: a v1 path to move to, or gone. */
export type OldAddress = { kind: "moved"; location: string } | { kind: "gone" };

const PREFIX = new RegExp(`^/(${LanguageSchema.options.join("|")})(?=/)`);

/** An old edition: its date and its slot (`/edition/2026-11-20-morning`). */
const OLD_EDITION = /^\/edition\/\d{4}-\d{2}-\d{2}-(?:morning|evening|None|pilot)$/;

/** A v1 slug (`SlugSchema`); an old one with CJK characters is not. */
const V1_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The old pages whose content is a v1 page of another name. */
const MOVED: Readonly<Record<string, string>> = {
  "/track-record": TRACK_RECORD_PATH,
  "/rising": "/",
  "/archive": "/",
  "/categories": "/",
  "/landing": "/",
  "/submit": "/about",
  "/atom.xml": "/feed.xml",
};

/** The old sections whose every page moved to one v1 page. */
const MOVED_SECTIONS: readonly (readonly [string, string])[] = [
  ["/category/", "/"],
  ["/level/", "/"],
];

/** The old data files and API, which have no v1 equivalent of the same shape. */
const GONE = new Set(["/api/editions", "/api/record"]);
const GONE_DATA = /^\/data\/[^/]+\.json$/;

/** The v1 page an old path (without its language) moved to, or null when it is not an old one. */
function moved(path: string): string | null | "gone" {
  if (GONE.has(path) || GONE_DATA.test(path)) return "gone";
  const own = MOVED[path];
  if (own !== undefined) return own;
  for (const [section, to] of MOVED_SECTIONS) if (path.startsWith(section)) return to;
  if (OLD_EDITION.test(path)) return "/";
  if (/^\/source-[^/]+$/.test(path)) return "/sources";
  return null;
}

/**
 * Where an old address moved, or null for any path that is not one. Only a
 * GET or HEAD moves (a 410 answers any method). `pathname` is the request's,
 * as the URL parser left it.
 */
export function oldAddress(pathname: string, method: string): OldAddress | null {
  const prefix = PREFIX.exec(pathname)?.[1];
  const rest = prefix === undefined ? pathname : pathname.slice(prefix.length + 1);
  const path = rest.length > 1 && rest.endsWith("/") ? rest.slice(0, -1) : rest;
  const to = moved(path);
  if (to === "gone") return { kind: "gone" };
  if (method !== "GET" && method !== "HEAD") return null;
  // `/en/topic/<old slug>`: straight to the bare path, whose lookup moves it
  // on, instead of the prefix's temporary redirect first.
  if (to === null && prefix === "en" && path.startsWith("/topic/")) {
    const slug = path.slice("/topic/".length);
    if (slug !== "" && !slug.includes("/") && !V1_SLUG.test(slug)) {
      return { kind: "moved", location: path };
    }
  }
  if (to === null) return null;
  const location = prefix === undefined || prefix === "en" ? to : `/${prefix}${to}`;
  return { kind: "moved", location };
}
