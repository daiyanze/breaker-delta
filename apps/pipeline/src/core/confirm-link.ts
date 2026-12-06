/**
 * The confirmation link's token (#143): a confirm email's link works for 48
 * hours from when it was made, as the email says. The token holds the
 * subscriber's id and when it was made, signed with HMAC-SHA-256 under a
 * secret only the pipeline holds, so it needs no stored row to check. The
 * subscribe flow (#81) makes one per request and checks it when the link is
 * opened; the secret is a Worker secret there, and local mode keeps it in
 * its key file (`SUBSCRIBE_SECRET`).
 *
 * The subscriber's token (#81), for the preferences and unsubscribe links,
 * is signed with the same secret but over a payload that names its
 * purpose (`manage.<id>`), and has two parts where a confirm token has
 * three: neither is ever accepted as the other. It does not expire, as an
 * unsubscribe link must keep working in an old email.
 */

/** How long a confirmation link works: 48 hours. */
export const CONFIRM_LINK_TTL_MS = 48 * 60 * 60 * 1000;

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

/** Whether a confirmation link's token is genuine and less than 48 hours old at `now`. */
export async function checkConfirmToken(
  secret: string,
  token: string,
  now: number,
): Promise<ConfirmCheck> {
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "invalid" };
  const [id, made, mac] = parts as [string, string, string];
  if (!same(mac, await sign(secret, `${id}.${made}`))) return { ok: false, reason: "invalid" };
  const madeAt = Number.parseInt(made, 36);
  if (!Number.isFinite(madeAt) || madeAt > now) return { ok: false, reason: "invalid" };
  if (now - madeAt >= CONFIRM_LINK_TTL_MS) return { ok: false, reason: "expired" };
  const subscriberId = new TextDecoder().decode(
    Uint8Array.from(atob(id.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)),
  );
  return { ok: true, subscriberId };
}

/** The purpose the subscriber's token is signed for, so a confirm token's signature never fits it. */
const MANAGE = "manage";

function decodeId(id: string): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(
      Uint8Array.from(atob(id.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)),
    );
  } catch {
    return null;
  }
}

/** The subscriber's own token, for the preferences and unsubscribe links: no expiry. */
export async function makeSubscriberToken(secret: string, subscriberId: string): Promise<string> {
  const id = base64url(encoder.encode(subscriberId));
  return `${id}.${await sign(secret, `${MANAGE}.${id}`)}`;
}

/** The subscriber's id when `token` is a subscriber token signed with `secret`, else null. */
export async function checkSubscriberToken(secret: string, token: string): Promise<string | null> {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [id, mac] = parts as [string, string];
  if (id === "" || !same(mac, await sign(secret, `${MANAGE}.${id}`))) return null;
  return decodeId(id);
}
