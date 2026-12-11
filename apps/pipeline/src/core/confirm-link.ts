/**
 * The confirmation link's token (#143): a confirm email's link works for
 * `pendingDeleteHours` hours from when it was made, as the email says: as
 * long as the unconfirmed address is kept, and no longer. The token holds the
 * subscriber's id and when it was made, signed with HMAC-SHA-256 under a
 * secret only the pipeline holds, so it needs no stored row to check. The
 * subscribe flow (#81) makes one per request and checks it when the link is
 * opened; the secret is a Worker secret there, and local mode keeps it in
 * its key file (`SUBSCRIBE_SECRET`).
 *
 * The subscriber's token (#81), for the preferences and unsubscribe links,
 * is signed with the same secret but over a payload that names its
 * purpose and the subscriber's own random key (`manage.<id>.<key>`, the
 * row's `token_key` in the private database, ADR 0012), and has two parts
 * where a confirm token has three: neither is ever accepted as the other.
 * It does not expire, as an unsubscribe link must keep working in an old
 * email; a new key for one row revokes that subscriber's links only. The
 * token names the id, so the pipeline can read the row's key before it
 * checks the signature.
 */

export type ConfirmCheck =
  | { ok: true; subscriberId: string }
  | { ok: false; reason: "expired" | "invalid" };

const encoder = new TextEncoder();

function base64url(bytes: Uint8Array): string {
  let text = "";
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sign(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return base64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payload))));
}

/** Compares two strings in time that does not depend on where they differ. */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** A token for the confirmation link of `subscriberId`, made at `now` (epoch ms). */
export async function makeConfirmToken(
  secret: string,
  subscriberId: string,
  now: number,
): Promise<string> {
  const payload = `${base64url(encoder.encode(subscriberId))}.${now.toString(36)}`;
  return `${payload}.${await sign(secret, payload)}`;
}

/**
 * Whether a confirmation link's token is genuine and less than `hours` old
 * at `now`. `hours` is the `pendingDeleteHours` setting: the link works as
 * long as the address it confirms is kept.
 */
export async function checkConfirmToken(
  secret: string,
  token: string,
  now: number,
  hours: number,
): Promise<ConfirmCheck> {
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "invalid" };
  const [id, made, mac] = parts as [string, string, string];
  if (!same(mac, await sign(secret, `${id}.${made}`))) return { ok: false, reason: "invalid" };
  const madeAt = Number.parseInt(made, 36);
  if (!Number.isFinite(madeAt) || madeAt > now) return { ok: false, reason: "invalid" };
  if (now - madeAt >= hours * 3_600_000) return { ok: false, reason: "expired" };
  const subscriberId = new TextDecoder().decode(
    Uint8Array.from(atob(id.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)),
  );
  return { ok: true, subscriberId };
}

/** The purpose the subscriber's token is signed for, so a confirm token's signature never fits it. */
const MANAGE = "manage";

function decodeId(id: string): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(
      Uint8Array.from(atob(id.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)),
    );
  } catch {
    return null;
  }
}

/** The subscriber's own token, for the preferences and unsubscribe links: no expiry. */
export async function makeSubscriberToken(
  secret: string,
  subscriberId: string,
  key: string,
): Promise<string> {
  if (key === "") throw new Error("a subscriber token needs the row's key");
  const id = base64url(encoder.encode(subscriberId));
  return `${id}.${await sign(secret, `${MANAGE}.${id}.${key}`)}`;
}

/**
 * The subscriber id a token in the subscriber token's shape names, not yet
 * checked: read the row's key with it, then `checkSubscriberToken`.
 */
export function subscriberTokenId(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 2 || parts[0] === "") return null;
  return decodeId(parts[0] as string);
}

/** Whether `token` is the subscriber token signed with `secret` over the row's `key`. */
export async function checkSubscriberToken(
  secret: string,
  token: string,
  key: string,
): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 2 || key === "") return false;
  const [id, mac] = parts as [string, string];
  return id !== "" && same(mac, await sign(secret, `${MANAGE}.${id}.${key}`));
}
