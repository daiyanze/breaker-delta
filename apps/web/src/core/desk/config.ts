/**
 * How the desk lets an editor in (#74, ADR 0011): one of four methods, read
 * from configuration (Worker vars and secrets on Cloudflare, the process
 * environment locally). No method is hard-wired; `local` is the default.
 * A value the site cannot use opens the desk to nobody.
 */
import type { DeskSignInMethod } from "@bd/ports";

/** The configuration names, as both adapters pass them through. */
export interface DeskVars {
  /** `local` (default), `password`, `access` or `proxy`. */
  DESK_SIGN_IN?: string | undefined;
  /** The desk password (method `password`): a secret, never logged or stored. */
  DESK_PASSWORD?: string | undefined;
  /** Who may open the desk (methods `access` and `proxy`): comma-separated, case ignored. */
  DESK_EDITORS?: string | undefined;
  /** The Cloudflare Access team domain, `<team>.cloudflareaccess.com` (method `access`). */
  DESK_ACCESS_TEAM?: string | undefined;
  /** The Access application's audience tag (method `access`). */
  DESK_ACCESS_AUD?: string | undefined;
  /** The header the sign-in proxy puts the user in (method `proxy`; default `x-forwarded-user`). */
  DESK_PROXY_HEADER?: string | undefined;
  /**
   * A shared secret the proxy sends in `x-desk-proxy-secret` (method
   * `proxy`), so a request that went around the proxy is refused.
   */
  DESK_PROXY_SECRET?: string | undefined;
}

export type DeskConfig =
  | { method: "local" }
  | { method: "password"; password: string }
  | { method: "access"; team: string; aud: string; editors: readonly string[] }
  | { method: "proxy"; header: string; secret: string; editors: readonly string[] }
  /** Configuration the site cannot use: nobody gets in. */
  | { method: "closed"; wanted: string };

export const DESK_METHODS: readonly DeskSignInMethod[] = ["local", "password", "access", "proxy"];

const TEAM = /^[a-z0-9-]+\.cloudflareaccess\.com$/;
const HEADER = /^[a-z0-9-]+$/;

const value = (v: string | undefined) => (v === undefined || v.trim() === "" ? null : v.trim());

function editors(v: string | undefined): string[] {
  return (v ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e !== "");
}

export function deskConfig(vars: DeskVars): DeskConfig {
  const wanted = value(vars.DESK_SIGN_IN)?.toLowerCase() ?? "local";
  switch (wanted) {
    case "local":
      return { method: "local" };
    case "password": {
      // Not trimmed: a password may end in a space.
      const password = vars.DESK_PASSWORD ?? "";
      return password === "" ? { method: "closed", wanted } : { method: "password", password };
    }
    case "access": {
      const team = value(vars.DESK_ACCESS_TEAM)?.toLowerCase() ?? "";
      const aud = value(vars.DESK_ACCESS_AUD);
      if (!TEAM.test(team) || aud === null) return { method: "closed", wanted };
      return { method: "access", team, aud, editors: editors(vars.DESK_EDITORS) };
    }
    case "proxy": {
      const header = (value(vars.DESK_PROXY_HEADER) ?? "x-forwarded-user").toLowerCase();
      const secret = value(vars.DESK_PROXY_SECRET);
      if (!HEADER.test(header) || secret === null) return { method: "closed", wanted };
      return { method: "proxy", header, secret, editors: editors(vars.DESK_EDITORS) };
    }
    default:
      return { method: "closed", wanted };
  }
}
