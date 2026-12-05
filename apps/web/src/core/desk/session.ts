/**
 * The password method's session (#74): a cookie holding its expiry and an
 * HMAC of it. The key is derived from the desk password, so the site keeps
 * no state and changing the password signs everyone out. Web Crypto only.
 */

export const SESSION_COOKIE = "bd_desk";
/** How long a password sign-in lasts. */
export const SESSION_MS = 12 * 60 * 60 * 1000;

const encoder = new TextEncoder();

function base64url(bytes: Uint8Array): string {
  let text = "";
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64url(text: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  const padded = text.replace(/-/g, "+").replace(/_/g, "/");
  let raw: string;
  try {
    raw = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  } catch {
    return null;
  }
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function key(password: string): Promise<CryptoKey> {
  const seed = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(`bd-desk-session\0${password}`),
  );
  return crypto.subtle.importKey("raw", seed, { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

/** A cookie value good until `now + SESSION_MS`. */
export async function issueSession(password: string, now: number): Promise<string> {
  const expires = String(now + SESSION_MS);
  const mac = await crypto.subtle.sign("HMAC", await key(password), encoder.encode(expires));
  return `${expires}.${base64url(new Uint8Array(mac))}`;
}

/** Whether the value is one `issueSession` made with this password, and not expired. */
export async function validSession(
  value: string | null,
  password: string,
  now: number,
): Promise<boolean> {
  if (value === null) return false;
  const [expires, mac, extra] = value.split(".");
  if (expires === undefined || mac === undefined || extra !== undefined) return false;
  if (!/^\d{1,15}$/.test(expires) || Number(expires) <= now) return false;
  const bytes = fromBase64url(mac);
  if (bytes === null) return false;
  // HMAC verify compares in constant time.
  return crypto.subtle.verify("HMAC", await key(password), bytes, encoder.encode(expires));
}

/** One cookie's value from the request's Cookie header. */
export function cookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}

/** A Set-Cookie header for the desk: HTTP only, same site only, the desk's paths only. */
export function sessionCookie(value: string, url: URL, maxAgeSeconds: number): string {
  const secure = url.protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${value}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSeconds}${secure}`;
}
