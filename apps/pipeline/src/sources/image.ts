/**
 * News images (ADR 0031): the preview image a publisher offers for an echo,
 * read from its feed (`parse.ts`) or its page's head (`page.ts`), and the
 * checks code runs before the address is kept.
 *
 * The address is fetched content (invariant 6): it is only ever stored and
 * written into an attribute by the renderer, never passed to a model. The
 * image itself is never downloaded: the site hotlinks it (section 3).
 */
import { USER_AGENT } from "./http.ts";
import { isPublicHost } from "./page.ts";
import { isWebUrl } from "./parse.ts";

/** The longest image address kept (ADR 0031, section 3). */
export const MAX_IMAGE_URL = 2048;

/** The largest image the `HEAD` check accepts, in bytes (ADR 0031, section 3). */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * The address an image may be shown from, or null: `raw` resolved against
 * `base` (the echo's or the page's URL), `https:` only, a public host, no
 * user name or password, at most `MAX_IMAGE_URL` characters.
 */
export function imageAddress(raw: string | null | undefined, base: string): string | null {
  const text = raw?.trim() ?? "";
  if (text === "" || text.length > MAX_IMAGE_URL) return null;
  let url: URL;
  try {
    url = new URL(text, base);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username !== "" || url.password !== "") return null;
  if (!isPublicHost(url)) return null;
  const href = url.href;
  return href.length > MAX_IMAGE_URL ? null : href;
}

/**
 * Whether robots directives (a meta tag's `content` or an `X-Robots-Tag`
 * header) refuse image previews: `noimageindex`, `max-image-preview:none`,
 * or `none` (ADR 0031, section 2). A header's rule may name a user agent
 * first (`googlebot: noimageindex`); it counts the same.
 */
export function refusesImages(directives: string | null | undefined): boolean {
  if (!directives) return false;
  return directives
    .toLowerCase()
    .split(",")
    .map((part) => {
      const rule = part.replace(/\s+/g, "");
      // `googlebot:noimageindex`: a user agent's name before the rule.
      const colon = rule.indexOf(":");
      const head = colon === -1 ? rule : rule.slice(0, colon);
      return colon !== -1 && !RULES_WITH_VALUES.has(head) ? rule.slice(colon + 1) : rule;
    })
    .some((d) => d === "noimageindex" || d === "max-image-preview:none" || d === "none");
}

/** Robots rules written `name:value`, which a user agent's name is not. */
const RULES_WITH_VALUES = new Set([
  "max-image-preview",
  "max-snippet",
  "max-video-preview",
  "unavailable_after",
]);

export interface ImageCheckOptions {
  timeoutMs: number;
  userAgent?: string;
  fetch?: typeof fetch;
}

export type ImageCheck = { ok: true } | { ok: false; error: string };

/** Redirect hops followed at most, as for pages. */
const MAX_REDIRECTS = 5;

/**
 * One `HEAD` request: the address answers with an image of at most
 * `MAX_IMAGE_BYTES` (when it says its length). Every redirect hop is checked
 * as `imageAddress` checks the first. Never throws; a failure is described in
 * this file's own words.
 */
export async function checkImage(url: string, opts: ImageCheckOptions): Promise<ImageCheck> {
  const doFetch = opts.fetch ?? fetch;
  const signal = AbortSignal.timeout(opts.timeoutMs);
  try {
    let current = url;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isWebUrl(current) || imageAddress(current, current) === null) {
        return { ok: false, error: "not a public https address" };
      }
      const res = await doFetch(current, {
        method: "HEAD",
        headers: { "user-agent": opts.userAgent ?? USER_AGENT, accept: "image/*" },
        signal,
        redirect: "manual",
      });
      await res.body?.cancel().catch(() => {});
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const location = res.headers.get("location");
        if (!location) return { ok: false, error: "redirect without a location" };
        try {
          current = new URL(location, current).href;
        } catch {
          return { ok: false, error: "not a web URL" };
        }
        continue;
      }
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const type = res.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
      if (!type.startsWith("image/")) return { ok: false, error: "not an image" };
      const length = Number(res.headers.get("content-length"));
      if (Number.isFinite(length) && length > MAX_IMAGE_BYTES) {
        return { ok: false, error: "image too large" };
      }
      return { ok: true };
    }
    return { ok: false, error: "too many redirects" };
  } catch (err) {
    const name = (err as { name?: unknown } | null)?.name;
    return {
      ok: false,
      error: typeof name === "string" && /^[A-Za-z]{1,40}$/.test(name) ? name : "Error",
    };
  }
}
