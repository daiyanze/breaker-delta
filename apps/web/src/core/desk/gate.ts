/**
 * Who may open the desk (#74, ADR 0011): every desk request passes here
 * first, and only `in` reaches a desk page or action. Each method decides
 * from what the request cannot forge on its own:
 *
 * - `local`: the client address the adapter saw on the socket is a loopback
 *   address, no proxy forwarded the request, and the `Host` names this
 *   machine (`localhost`, `127.0.0.1` or `[::1]`, any port). The last one
 *   stops DNS rebinding: a page on another site whose name now resolves to
 *   127.0.0.1 reaches the socket from loopback, but with its own name as the
 *   Host. On Cloudflare there is no socket address, so nobody gets in.
 * - `password`: a session cookie the site signed (`session.ts`).
 * - `access`: a Cloudflare Access token, verified (`access.ts`), whose email
 *   is on `DESK_EDITORS`.
 * - `proxy`: the proxy's shared secret, and a user on `DESK_EDITORS`.
 */
import type { DeskEditor } from "@bd/ports";
import { ACCESS_HEADER, accessEmail } from "./access.ts";
import type { DeskConfig } from "./config.ts";
import { cookie, SESSION_COOKIE, validSession } from "./session.ts";

export type Admission =
  | { kind: "in"; editor: DeskEditor }
  /** Password method, no valid session: the sign-in page. */
  | { kind: "sign-in" }
  /** This machine only, and the request came from elsewhere. */
  | { kind: "not-this-machine" }
  /** Signed in through Access or the proxy, but not on the list. */
  | { kind: "unlisted"; account: string }
  /** No usable configuration, or no identity where one was required. */
  | { kind: "closed" };

/** The editor id of this machine, in the audit log. */
export const THIS_MACHINE = "this-machine";
/** The editor id of the shared password, in the audit log. */
export const PASSWORD_EDITOR = "password";

/** Headers a proxy in front of the site adds. With any of them the request is not this machine's. */
const FORWARDED = [
  "forwarded",
  "x-forwarded-for",
  "x-real-ip",
  "cf-connecting-ip",
  "true-client-ip",
];

/** 127.0.0.0/8, ::1, and either as an IPv4-mapped IPv6 address. */
export function isLoopback(address: string | null): boolean {
  if (address === null) return false;
  const a = address.toLowerCase().replace(/^\[|\]$/g, "");
  if (a === "::1" || a === "0:0:0:0:0:0:0:1") return true;
  const v4 = a.startsWith("::ffff:") ? a.slice(7) : a;
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v4);
}

/** Host names that can only mean this machine; a rebound name cannot pass as one. */
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Whether the request names this machine: its URL's host and its Host header, if any. */
export function isLoopbackHost(request: Request): boolean {
  const names = [new URL(request.url).hostname];
  const header = request.headers.get("host");
  if (header !== null) {
    try {
      names.push(new URL(`http://${header}`).hostname);
    } catch {
      return false;
    }
  }
  return names.every((name) => LOOPBACK_HOSTS.has(name.toLowerCase()));
}

/** Constant-time string comparison (the proxy's secret). */
function same(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export interface GateInput {
  request: Request;
  config: DeskConfig;
  /** The client address the adapter saw on the socket; null where it has none (Cloudflare). */
  clientAddress: string | null;
  now: number;
  fetch: typeof fetch;
}

export async function admit(input: GateInput): Promise<Admission> {
  const { request, config } = input;
  switch (config.method) {
    case "local": {
      const forwarded = FORWARDED.some((h) => request.headers.has(h));
      if (forwarded || !isLoopback(input.clientAddress) || !isLoopbackHost(request)) {
        return { kind: "not-this-machine" };
      }
      return { kind: "in", editor: { id: THIS_MACHINE, method: "local" } };
    }
    case "password": {
      const ok = await validSession(cookie(request, SESSION_COOKIE), config.password, input.now);
      if (!ok) return { kind: "sign-in" };
      return { kind: "in", editor: { id: PASSWORD_EDITOR, method: "password" } };
    }
    case "access": {
      const email = await accessEmail(request.headers.get(ACCESS_HEADER), {
        team: config.team,
        aud: config.aud,
        now: input.now,
        fetch: input.fetch,
      });
      if (email === null) return { kind: "closed" };
      if (!config.editors.includes(email.toLowerCase()))
        return { kind: "unlisted", account: email };
      return { kind: "in", editor: { id: email.toLowerCase(), method: "access" } };
    }
    case "proxy": {
      if (!same(request.headers.get("x-desk-proxy-secret") ?? "", config.secret)) {
        return { kind: "closed" };
      }
      const user = request.headers.get(config.header)?.trim() ?? "";
      if (user === "") return { kind: "closed" };
      if (!config.editors.includes(user.toLowerCase())) return { kind: "unlisted", account: user };
      return { kind: "in", editor: { id: user.toLowerCase(), method: "proxy" } };
    }
    case "closed":
      return { kind: "closed" };
  }
}
