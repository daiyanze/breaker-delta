// Helper (not a check), loaded with `bun --preload` in front of
// `apps/local/start.ts` when a check runs the desk with the Cloudflare
// Access method. There is no network in a check, so this stands in for the
// one host Access needs: it makes an RSA key, answers the team's
// `/cdn-cgi/access/certs` with it, and prints a signed token for the editor
// in DESK_EDITORS, which the launcher reads from the output. Every other
// request goes to the real `fetch`.
const team = process.env.DESK_ACCESS_TEAM ?? "";
const aud = process.env.DESK_ACCESS_AUD ?? "";
const email = (process.env.DESK_EDITORS ?? "").split(",")[0]?.trim() ?? "";
const kid = "desk-signin-check";

const pair = (await crypto.subtle.generateKey(
  {
    name: "RSASSA-PKCS1-v1_5",
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: "SHA-256",
  },
  true,
  ["sign", "verify"],
)) as CryptoKeyPair;
const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);

const b64 = (data: Uint8Array | string) =>
  Buffer.from(data).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const now = Math.floor(Date.now() / 1000);
const head = b64(JSON.stringify({ alg: "RS256", kid, typ: "JWT" }));
const body = b64(
  JSON.stringify({ aud: [aud], iss: `https://${team}`, email, iat: now, exp: now + 3 * 3600 }),
);
const signature = new Uint8Array(
  await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    pair.privateKey,
    new TextEncoder().encode(`${head}.${body}`),
  ),
);
const token = `${head}.${body}.${b64(signature)}`;

const realFetch = globalThis.fetch;
const certs = `https://${team}/cdn-cgi/access/certs`;
globalThis.fetch = Object.assign((input: RequestInfo | URL, init?: RequestInit) => {
  const url = input instanceof Request ? input.url : String(input);
  if (url === certs) {
    const key = { kid, kty: "RSA", alg: "RS256", n: jwk.n, e: jwk.e };
    return Promise.resolve(Response.json({ keys: [key] }));
  }
  return realFetch(input, init);
}, realFetch) as typeof fetch;

console.log(`[desk-signin] access-token ${token}`);
