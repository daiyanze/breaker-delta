/**
 * The addresses of the site before 1.0 (ADR 0029, item 7). The old site had
 * Chinese at the root and `/en/`, `/ja/` prefixes; its pages had other
 * names. A GET or HEAD for one answers 301 to the v1 page with the same
 * content, or 410 where v1 has nothing of the same shape. An old topic's
 * own address, `/topic/<old slug>`, is the topic route's to answer: its
 * lookup finds the slug in `legacy_slug` (`@bd/queries`, `topic.ts`).
 *
 * The language prefix is kept, and the old Chinese root path goes to the
 * bare path, because the same path is a v1 page in the default language.
 * The prefix is then the site's to read (`languages.ts`, `locate`): a
 * prefix naming the default language, or one not enabled, goes on to the
 * bare path with a temporary redirect. So `/en/track-record` reaches
 * `/record` on a site whose default is English, and stays English on one
 * whose default is not: a permanent redirect must not depend on a setting.
 * `/zh/…` never existed on the old site; it is read like the others.
 *
 * Every path literal here is a first segment the landing page sends to the
 * beat too (`apps/landing/src/core/redirects.ts`, whose test reads this
 * file).
 */
import { LanguageSchema } from "@bd/contracts";
import { ARCHIVE_PATH, archiveDayPath } from "./pages/archive-path.ts";
import { TRACK_RECORD_PATH } from "./pages/verdicts.tsx";

/** What an old address answers: a v1 path to move to, or gone. */
export type OldAddress = { kind: "moved"; location: string } | { kind: "gone" };

const PREFIX = new RegExp(`^/(${LanguageSchema.options.join("|")})(?=/)`);

/**
 * An old edition: its date and its slot (`/edition/2026-11-20-morning`).
 * It moves to the archive's page of that date (ADR 0029, item 9), which
 * names the day in the site's time zone; the old site dated its editions
 * in Asia/Tokyo, the official instance's zone.
 */
const OLD_EDITION = /^\/edition\/(\d{4}-\d{2}-\d{2})-(?:morning|evening|None|pilot)$/;

/** The old pages whose content is a v1 page of another name. */
const MOVED: Readonly<Record<string, string>> = {
  "/track-record": TRACK_RECORD_PATH,
  "/rising": "/",
  "/categories": "/",
  "/landing": "/",
  "/submit": "/about",
  "/atom.xml": "/feed.xml",
};

/** The old sections whose every page, and the section itself, moved to one v1 page. */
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
  for (const [section, to] of MOVED_SECTIONS) {
    if (path.startsWith(section) || path === section.slice(0, -1)) return to;
  }
  const edition = OLD_EDITION.exec(path)?.[1];
  if (edition !== undefined) return archiveDayPath(edition);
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
  // The old archive's own address had a slash at its end; v1's has none.
  // Read before the slash is dropped, or `/archive` would move to itself.
  if (rest === `${ARCHIVE_PATH}/`) {
    if (method !== "GET" && method !== "HEAD") return null;
    return {
      kind: "moved",
      location: prefix === undefined ? ARCHIVE_PATH : `/${prefix}${ARCHIVE_PATH}`,
    };
  }
  const path = rest.length > 1 && rest.endsWith("/") ? rest.slice(0, -1) : rest;
  const to = moved(path);
  if (to === "gone") return { kind: "gone" };
  if (to === null || (method !== "GET" && method !== "HEAD")) return null;
  const location = prefix === undefined ? to : `/${prefix}${to}`;
  return { kind: "moved", location };
}
