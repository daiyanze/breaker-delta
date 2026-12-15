/**
 * Participants (#658, v2 wave algorithm #679). Independent sources are
 * counted per participant: one publisher, company or community counts once
 * across all fetch groups (invariant 3, as the owner approved on
 * 2026-12-15). Pure: reads URLs with the WHATWG URL parser and nothing else.
 *
 * Each fetch group names how its echoes are keyed (`ParticipantRule`); the
 * caller passes it, so the source list stays out of core.
 *
 * 1. `owner`: an official blog. The owner company, from the host's main
 *    label (`openai.com` -> `openai`); a brand top-level domain names the
 *    owner itself (`deepmind.google` -> `google`).
 * 2. `bluesky`: the account's handle, from `bsky.app/profile/<handle>/...`.
 *    A handle on a domain of its own is keyed by that domain's main label
 *    (`theverge.com` -> `theverge`, the same key as the outlet's own site);
 *    one under `bsky.social` by its first label.
 * 3. `outlet`: Google News. The outlet named after the title's last
 *    " - " (`Headline - The Verge` -> `theverge`), letters and digits only,
 *    lower case.
 * 4. `community`: Hacker News, DEV, Lobsters. The group itself, one
 *    participant each.
 * 5. `domain` (the default): the URL host's main label.
 *
 * A key that cannot be read (no handle, no outlet, a URL that does not
 * parse or is on a host reserved for examples and tests) falls back to the
 * group itself, so a bad link never adds a participant of its own.
 */

export type ParticipantRule = "owner" | "bluesky" | "outlet" | "community" | "domain";

/** What a participant key is read from. */
export interface ParticipantSource {
  groupId: string;
  url: string;
  title: string;
}

/**
 * Second-level labels under which a registrable name sits one label lower
 * (`bbc.co.uk` -> `bbc`). A short list, not the public suffix list: a name
 * it misses is keyed by its second-level label, which only ever merges
 * publishers of one country domain that the list does not name.
 */
const SECOND_LEVEL: ReadonlySet<string> = new Set([
  "ac",
  "co",
  "com",
  "edu",
  "gov",
  "ne",
  "net",
  "or",
  "org",
]);

/** Brand top-level domains whose owner is the domain itself (`blog.google`). */
const BRAND_TLDS: ReadonlySet<string> = new Set(["google", "microsoft", "amazon", "nvidia"]);

/** Letters and digits only, lower case: `The Verge` and `theverge` meet. */
function squash(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

/** The main label of a host: `www.theverge.com` -> `theverge`; null when none. */
export function mainLabel(host: string): string | null {
  const labels = host.toLowerCase().replace(/\.$/, "").split(".").filter(Boolean);
  if (labels.length === 0) return null;
  if (labels.length === 1) return labels[0] ?? null;
  const tld = labels[labels.length - 1] as string;
  if (BRAND_TLDS.has(tld)) return tld;
  const second = labels[labels.length - 2] as string;
  if (labels.length >= 3 && tld.length === 2 && SECOND_LEVEL.has(second)) {
    return labels[labels.length - 3] ?? null;
  }
  return second;
}

/**
 * Whether a host is reserved for examples and tests (RFC 2606, RFC 6761):
 * no publisher lives there, so it names no participant. Recorded fixtures
 * and tests use them for every group.
 */
function reserved(host: string): boolean {
  const labels = host.toLowerCase().split(".");
  const tld = labels[labels.length - 1] ?? "";
  if (["test", "example", "invalid", "localhost"].includes(tld)) return true;
  return labels[labels.length - 2] === "example" && ["com", "net", "org"].includes(tld);
}

function hostOf(url: string): string | null {
  try {
    const host = new URL(url).hostname;
    return host && !reserved(host) ? host : null;
  } catch {
    return null;
  }
}

function blueskyKey(url: string): string | null {
  let path: string;
  try {
    const u = new URL(url);
    if (u.hostname !== "bsky.app") return null;
    path = u.pathname;
  } catch {
    return null;
  }
  const handle = /^\/profile\/([^/]+)/.exec(path)?.[1]?.toLowerCase();
  if (!handle || handle.startsWith("did:")) return null;
  if (handle.endsWith(".bsky.social")) return squash(handle.split(".")[0] ?? "") || null;
  return mainLabel(handle);
}

function outletKey(title: string): string | null {
  const at = title.lastIndexOf(" - ");
  if (at === -1) return null;
  return squash(title.slice(at + 3)) || null;
}

/** The participant an echo counts for, under its group's rule. */
export function participantOf(echo: ParticipantSource, rule: ParticipantRule = "domain"): string {
  let key: string | null;
  switch (rule) {
    case "community":
      key = null;
      break;
    case "bluesky":
      key = blueskyKey(echo.url);
      break;
    case "outlet":
      key = outletKey(echo.title);
      break;
    default: {
      const host = hostOf(echo.url);
      key = host === null ? null : mainLabel(host);
    }
  }
  const squashed = key === null ? "" : squash(key);
  return squashed === "" ? `group:${echo.groupId}` : squashed;
}
