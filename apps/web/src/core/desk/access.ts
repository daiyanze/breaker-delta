/**
 * Cloudflare Access (#74, ADR 0011), one of the desk's four methods: the
 * request's `Cf-Access-Jwt-Assertion` is verified against the team's
 * signing keys, its audience and issuer checked, and its email read. A
 * header alone is never trusted. Web Crypto and `fetch` only.
 */

export const ACCESS_HEADER = "cf-access-jwt-assertion";

interface Jwk {
  kid?: string;
  kty: string;
  n?: string;
  e?: string;
  alg?: string;
}

const decoder = new TextDecoder();

function bytes(part: string): Uint8Array<ArrayBuffer> {
  const padded = part.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const json = (part: string): unknown => JSON.parse(decoder.decode(bytes(part)));

/** Signing keys per team, kept for ten minutes in this isolate or process. */
const KEYS_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; keys: Jwk[] }>();

async function teamKeys(team: string, get: typeof fetch, now: number): Promise<Jwk[]> {
  const hit = cache.get(team);
  if (hit !== undefined && now - hit.at < KEYS_MS) return hit.keys;
  const res = await get(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`access certs: ${res.status}`);
  const body = (await res.json()) as { keys?: Jwk[] };
  const keys = Array.isArray(body.keys) ? body.keys : [];
  cache.set(team, { at: now, keys });
  return keys;
}

export interface AccessCheck {
  team: string;
  aud: string;
  now: number;
  fetch: typeof fetch;
}

/** The token's email when it is a valid Access token for this application, else null. */
export async function accessEmail(
  token: string | null,
  check: AccessCheck,
): Promise<string | null> {
  if (token === null) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [head = "", body = "", signature = ""] = parts;
  try {
    const header = json(head) as { alg?: unknown; kid?: unknown };
    if (header.alg !== "RS256" || typeof header.kid !== "string") return null;
    const jwk = (await teamKeys(check.team, check.fetch, check.now)).find(
      (k) => k.kid === header.kid && k.kty === "RSA",
    );
    if (jwk === undefined || jwk.n === undefined || jwk.e === undefined) return null;
    const pub: JsonWebKey = { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true };
    const key = await crypto.subtle.importKey(
      "jwk",
      pub,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const ok = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      bytes(signature),
      new TextEncoder().encode(`${head}.${body}`),
    );
    if (!ok) return null;
    const claims = json(body) as {
      aud?: unknown;
      iss?: unknown;
      exp?: unknown;
      nbf?: unknown;
      email?: unknown;
    };
    const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!auds.includes(check.aud)) return null;
    if (claims.iss !== `https://${check.team}`) return null;
    const seconds = check.now / 1000;
    if (typeof claims.exp !== "number" || claims.exp <= seconds) return null;
    if (typeof claims.nbf === "number" && claims.nbf > seconds) return null;
    return typeof claims.email === "string" && claims.email !== "" ? claims.email : null;
  } catch {
    return null;
  }
}

/** For tests: forget the cached keys. */
export function clearAccessKeys(): void {
  cache.clear();
}
