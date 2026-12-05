/**
 * The desk's routes under `/admin` (#74, ADR 0020 section 9). Every request
 * passes the gate (`gate.ts`) before it sees a desk page; a refusal is a
 * 403, or for the password method a redirect to its sign-in form. The site
 * itself writes nothing: sign-in, sign-out and every later desk action go to
 * the pipeline through `DeskActions` (ADR 0010), which audits each one.
 *
 * A request that changes something must come from a desk page: its
 * `Origin` must equal the request's own origin. That origin comes from the
 * `Host` header, so on its own it does not stop a DNS-rebinding page (its
 * Origin and Host are both the attacker's name); the gate closes that for
 * the `local` method by accepting only a loopback `Host`, and the password
 * cookie is `SameSite=Strict` and bound to the real host.
 */
import type { Language } from "@bd/contracts";
import type { DeskActions } from "@bd/ports";
import { renderDocument } from "@bd/ui/runtime";
import type { VNode } from "preact";
import {
  DESK_LANGUAGE_PATH,
  DESK_PATH,
  DESK_SIGN_IN_PATH,
  DESK_SIGN_OUT_PATH,
  deskPage,
  deskRefusedPage,
  deskSignInPage,
} from "../pages/desk.tsx";
import { type DeskConfig, type DeskVars, deskConfig } from "./config.ts";
import { type Admission, admit, PASSWORD_EDITOR } from "./gate.ts";
import { deskLanguage, deskLanguageOf, languageCookie } from "./language.ts";
import { issueSession, sessionCookie } from "./session.ts";

export interface DeskOptions {
  vars: DeskVars;
  /** The pipeline's desk actions; null where there is no pipeline to ask (previews). */
  actions: DeskActions | null;
  /** Outbound HTTP, for Cloudflare Access's signing keys. Default: the global `fetch`. */
  fetch?: typeof fetch;
  now?: () => number;
}

/** What the adapter knows about the connection that the request does not say. */
export interface Connection {
  /** The client address on the socket; null where the adapter has none (Cloudflare). */
  address: string | null;
}

export function isDeskPath(pathname: string): boolean {
  return pathname === DESK_PATH || pathname.startsWith(`${DESK_PATH}/`);
}

const PRIVATE = { "cache-control": "no-store", "x-frame-options": "DENY" } as const;

function page(document: VNode, status: number, headers: Record<string, string> = {}): Response {
  return new Response(renderDocument(document), {
    status,
    headers: { "content-type": "text/html; charset=utf-8", ...PRIVATE, ...headers },
  });
}

function seeOther(location: string, headers: Record<string, string> = {}): Response {
  return new Response(null, { status: 303, headers: { location, ...PRIVATE, ...headers } });
}

function refused(lang: Language, admission: Exclude<Admission, { kind: "in" }>): Response {
  if (admission.kind === "sign-in") return seeOther(DESK_SIGN_IN_PATH);
  return page(deskRefusedPage(lang, admission), 403);
}

/** Constant-time comparison of the typed password with the configured one. */
async function matches(typed: string, password: string): Promise<boolean> {
  const digest = async (s: string) =>
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([digest(typed), digest(password)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

async function signIn(
  request: Request,
  url: URL,
  lang: Language,
  config: Extract<DeskConfig, { method: "password" }>,
  options: DeskOptions,
  now: number,
): Promise<Response> {
  if (options.actions === null) return page(deskRefusedPage(lang, { kind: "closed" }), 503);
  const form = await request.formData().catch(() => null);
  const typed = form?.get("password");
  const matched = typeof typed === "string" && (await matches(typed, config.password));
  const result = await options.actions.signIn({
    editor: { id: PASSWORD_EDITOR, method: "password" },
    matched,
  });
  if (result.kind === "ok") {
    const value = await issueSession(config.password, result.sessionUntil);
    const maxAge = Math.max(0, Math.floor((result.sessionUntil - now) / 1000));
    return seeOther(DESK_PATH, { "set-cookie": sessionCookie(value, request, url, maxAge) });
  }
  if (result.kind === "wrong") {
    return page(deskSignInPage(lang, { kind: "wrong", triesLeft: result.triesLeft }), 401);
  }
  return page(deskSignInPage(lang, { kind: "paused", until: result.until }), 429, {
    "retry-after": String(Math.max(1, Math.ceil((result.until - now) / 1000))),
  });
}

export async function serveDesk(
  request: Request,
  options: DeskOptions,
  connection: Connection,
): Promise<Response> {
  const url = new URL(request.url);
  const now = (options.now ?? Date.now)();
  const lang = deskLanguage(request);
  const config = deskConfig(options.vars);
  const reading = request.method === "GET" || request.method === "HEAD";
  if (!reading && request.headers.get("origin") !== url.origin) {
    return page(deskRefusedPage(lang, { kind: "closed" }), 403);
  }
  const admission = await admit({
    request,
    config,
    clientAddress: connection.address,
    now,
    fetch: options.fetch ?? fetch,
  });

  if (url.pathname === DESK_SIGN_IN_PATH && config.method === "password") {
    if (admission.kind === "in") return seeOther(DESK_PATH);
    if (reading) return page(deskSignInPage(lang, null), 200);
    if (request.method === "POST") return signIn(request, url, lang, config, options, now);
  }

  if (admission.kind !== "in") return refused(lang, admission);
  const { editor } = admission;

  if (url.pathname === DESK_SIGN_OUT_PATH && request.method === "POST") {
    await options.actions?.signOut(editor);
    return seeOther(
      "/",
      editor.method === "password" ? { "set-cookie": sessionCookie("", request, url, 0) } : {},
    );
  }
  // The top bar's language switch (#139): remembered, then the desk again.
  if (url.pathname === DESK_LANGUAGE_PATH && request.method === "POST") {
    const form = await request.formData().catch(() => null);
    const picked = deskLanguageOf(form?.get("lang"));
    return seeOther(
      DESK_PATH,
      picked === null ? {} : { "set-cookie": languageCookie(picked, request, url) },
    );
  }
  if (url.pathname === DESK_PATH || url.pathname === `${DESK_PATH}/`) {
    if (!reading)
      return new Response("method not allowed", {
        status: 405,
        headers: { allow: "GET", ...PRIVATE },
      });
    return page(
      deskPage(lang, {
        account: editor.id,
        method: editor.method,
        canSignOut: editor.method === "password",
        tab: url.searchParams.get("tab"),
      }),
      200,
    );
  }
  return new Response("not found", { status: 404, headers: PRIVATE });
}
