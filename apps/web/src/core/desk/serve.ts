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
import type { DeskActions, DeskEditor, DeskMail } from "@bd/ports";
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
import {
  DESK_SETTINGS_PATH,
  deskSettingsPage,
  NOT_JSON,
  readSettingsForm,
  SETTINGS_VERSION_FIELD,
  type SettingsNotice,
} from "../pages/desk-settings.tsx";
import { deskSetupPage } from "../pages/desk-setup.tsx";
import {
  DESK_VERDICTS_PATH,
  deskVerdictsPage,
  VERDICT_FIELDS,
  type VerdictsNotice,
} from "../pages/desk-verdicts.tsx";
import { type DeskConfig, type DeskVars, deskConfig } from "./config.ts";
import { type Admission, admit, PASSWORD_EDITOR } from "./gate.ts";
import { deskLanguage, deskLanguageOf, languageCookie } from "./language.ts";
import { MAIL_HANDLERS, MAIL_PREVIEW_PATH, MAIL_READS } from "./mail.ts";
import { issueSession, sessionCookie } from "./session.ts";
import { SETUP_HANDLERS, type SetupRequest, showSetup } from "./setup.ts";
import { showDesk, TAB_HANDLERS, type TabRequest } from "./tabs.ts";

export interface DeskOptions {
  vars: DeskVars;
  /** The pipeline's desk actions; null where there is no pipeline to ask (previews). */
  actions: DeskActions | null;
  /** The Mail tab's actions (#156), over the same binding; null or absent where there are none. */
  mail?: DeskMail | null;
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

/**
 * The password form, or, while sign-in is paused, the time to try again:
 * the pipeline's pause read over the same binding (it writes nothing), so a
 * fresh visit is told too. If the read fails the form is shown; the
 * pipeline still judges every try.
 */
async function signInForm(
  lang: Language,
  options: DeskOptions,
  now: number,
  timeZone: () => Promise<string>,
): Promise<Response> {
  const until = await (options.actions?.pausedUntil() ?? Promise.resolve(null)).catch(() => null);
  if (until !== null && until > now) {
    return page(deskSignInPage(lang, { kind: "paused", until, timeZone: await timeZone() }), 200);
  }
  return page(deskSignInPage(lang, { kind: "password", triesLeft: null }), 200);
}

async function signIn(
  request: Request,
  url: URL,
  lang: Language,
  config: Extract<DeskConfig, { method: "password" }>,
  options: DeskOptions,
  now: number,
  timeZone: () => Promise<string>,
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
    return page(deskSignInPage(lang, { kind: "password", triesLeft: result.triesLeft }), 401);
  }
  const zone = await timeZone();
  return page(deskSignInPage(lang, { kind: "paused", until: result.until, timeZone: zone }), 429, {
    "retry-after": String(Math.max(1, Math.ceil((result.until - now) / 1000))),
  });
}

/**
 * The Settings tab (#75): GET shows the form and the history; POST sends the
 * change to the pipeline, then goes back to the tab (303) when it was
 * stored, or shows the form again with the submitted values and the
 * reasons when it was refused (422), or with the values now when another
 * editor saved since the form was rendered (409).
 */
async function serveSettings(
  request: Request,
  url: URL,
  lang: Language,
  editor: DeskEditor,
  actions: DeskActions | null,
): Promise<Response> {
  if (actions === null) return page(deskRefusedPage(lang, { kind: "closed" }), 503);
  if (request.method === "GET" || request.method === "HEAD") {
    const done = url.searchParams.get("done");
    const notice: SettingsNotice = done === "saved" || done === "unchanged" ? done : null;
    return page(deskSettingsPage(lang, { view: await actions.settings(), notice }), 200);
  }
  if (request.method !== "POST") {
    return new Response("method not allowed", {
      status: 405,
      headers: { allow: "GET, POST", ...PRIVATE },
    });
  }
  const view = await actions.settings();
  const form = await request.formData().catch(() => new FormData());
  const { patch, submitted, notJson } = readSettingsForm(form, view.current);
  // The version the form was rendered from: a change saved by another editor
  // since then is a conflict, never overwritten by this form's older values.
  // A post without one is treated as made against nothing current.
  const version = form.get(SETTINGS_VERSION_FIELD);
  const result = await actions.changeSettings(
    editor,
    patch,
    typeof version === "string" ? version : "",
  );
  if (result.kind === "saved" || result.kind === "unchanged") {
    return seeOther(`${DESK_SETTINGS_PATH}?done=${result.kind}`);
  }
  if (result.kind === "conflict") {
    const now = await actions.settings();
    return page(deskSettingsPage(lang, { view: now, notice: "conflict" }), 409);
  }
  const issues = result.issues.map((issue) =>
    notJson.includes(issue.key) ? { ...issue, code: NOT_JSON } : issue,
  );
  return page(deskSettingsPage(lang, { view, notice: "invalid", submitted, issues }), 422);
}

/**
 * The Verdicts tab (#80): GET shows the verdicts waiting for the desk and
 * the confirmed ones; POST sends one ruling to the pipeline, then goes back
 * to the tab (303) when it was stored, or shows the tab again with the
 * reason it was refused beside the form, and what was typed into it: 422 for
 * a ruling with no reason or an unknown outcome, 404 for a verdict that is
 * not there, 409 when it was ruled on since the page was rendered.
 */
async function serveVerdicts(
  request: Request,
  url: URL,
  lang: Language,
  editor: DeskEditor,
  actions: DeskActions | null,
): Promise<Response> {
  if (actions === null) return page(deskRefusedPage(lang, { kind: "closed" }), 503);
  if (request.method === "GET" || request.method === "HEAD") {
    const done = url.searchParams.get("done");
    const notice: VerdictsNotice = done === "confirmed" || done === "ruled" ? { kind: done } : null;
    return page(deskVerdictsPage(lang, { view: await actions.verdicts(), notice }), 200);
  }
  if (request.method !== "POST") {
    return new Response("method not allowed", {
      status: 405,
      headers: { allow: "GET, POST", ...PRIVATE },
    });
  }
  const form = await request.formData().catch(() => new FormData());
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  const verdictId = text(VERDICT_FIELDS.verdict);
  const outcome = text(VERDICT_FIELDS.outcome);
  const reason = text(VERDICT_FIELDS.reason);
  const reasonLang = text(VERDICT_FIELDS.lang);
  const confirm = text(VERDICT_FIELDS.action) === "confirm";
  const result = await actions.ruleVerdict(
    editor,
    confirm
      ? { kind: "confirm", verdictId }
      : { kind: "rule", verdictId, outcome, reason, lang: reasonLang },
  );
  if (result.kind === "ok") {
    return seeOther(`${DESK_VERDICTS_PATH}?done=${confirm ? "confirmed" : "ruled"}`);
  }
  const status = { "no-reason": 422, invalid: 422, unknown: 404, stale: 409 }[result.kind];
  const notice: VerdictsNotice = {
    kind: result.kind,
    verdictId,
    outcome,
    reason,
    lang: reasonLang,
  };
  return page(deskVerdictsPage(lang, { view: await actions.verdicts(), notice }), status);
}

/**
 * `timeZone` is the site's (`SiteMeta.timeZone`), asked only when the page
 * says the time sign-in opens again; UTC without one.
 */
export async function serveDesk(
  request: Request,
  options: DeskOptions,
  connection: Connection,
  timeZone: () => Promise<string> = async () => "UTC",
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

  // The top bar's language switch (#139): remembered, then the desk again,
  // which the gate lets in or not. Also from the sign-in page and from
  // someone signed in but not on the list (#152), who see the same bar;
  // never from another machine or a desk that is not set up.
  const switching =
    admission.kind === "in" || admission.kind === "sign-in" || admission.kind === "unlisted";
  if (url.pathname === DESK_LANGUAGE_PATH && request.method === "POST" && switching) {
    const form = await request.formData().catch(() => null);
    const picked = deskLanguageOf(form?.get("lang"));
    return seeOther(
      DESK_PATH,
      picked === null ? {} : { "set-cookie": languageCookie(picked, request, url) },
    );
  }

  if (url.pathname === DESK_SIGN_IN_PATH && config.method === "password") {
    if (admission.kind === "in") return seeOther(DESK_PATH);
    if (reading) return signInForm(lang, options, now, timeZone);
    if (request.method === "POST") {
      return signIn(request, url, lang, config, options, now, timeZone);
    }
  }
  // The methods without a password (#152, board 45): who they let in, and
  // the button that goes to the desk. `/admin` itself opens the desk.
  if (url.pathname === DESK_SIGN_IN_PATH && admission.kind === "in" && reading) {
    const { editor } = admission;
    if (editor.method !== "password") {
      return page(
        deskSignInPage(lang, { kind: "in", method: editor.method, account: editor.id }),
        200,
      );
    }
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
  if (url.pathname === DESK_SETTINGS_PATH) {
    return serveSettings(request, url, lang, editor, options.actions);
  }
  if (url.pathname === DESK_VERDICTS_PATH) {
    return serveVerdicts(request, url, lang, editor, options.actions);
  }
  const shell = {
    account: editor.id,
    method: editor.method,
    canSignOut: editor.method === "password",
  };
  const actions = options.actions;
  const tabs: TabRequest | null =
    actions === null
      ? null
      : {
          lang,
          editor,
          actions,
          mail: options.mail ?? null,
          now,
          draw: (view, status) => page(deskPage(lang, { ...shell, ...view }), status),
          seeOther: (location) => seeOther(location),
        };
  const setup: SetupRequest | null =
    actions === null
      ? null
      : {
          lang,
          editor,
          actions,
          shell,
          draw: (view, status) => page(deskSetupPage(lang, view), status),
          seeOther: (location) => seeOther(location),
        };
  // The tabs' forms (#140) and setup's (#153): each writes through the pipeline.
  const setupHandler = SETUP_HANDLERS[url.pathname];
  if (setupHandler !== undefined) {
    if (request.method !== "POST") {
      return new Response("method not allowed", {
        status: 405,
        headers: { allow: "POST", ...PRIVATE },
      });
    }
    if (setup === null) return page(deskRefusedPage(lang, { kind: "closed" }), 503);
    return setupHandler(setup, await request.formData().catch(() => new FormData()));
  }
  // The Mail tab's two pages of email HTML (#156): reads, GET only, and POST
  // for the preview, which a long draft is posted to (the Origin check above holds).
  const read = MAIL_READS[url.pathname];
  if (read !== undefined) {
    const posted = request.method === "POST" && url.pathname === MAIL_PREVIEW_PATH;
    if (!reading && !posted) {
      return new Response("method not allowed", {
        status: 405,
        headers: { allow: url.pathname === MAIL_PREVIEW_PATH ? "GET, POST" : "GET", ...PRIVATE },
      });
    }
    if (tabs === null) return page(deskRefusedPage(lang, { kind: "closed" }), 503);
    return read(tabs, url, posted ? await request.formData().catch(() => new FormData()) : null);
  }
  const handler = TAB_HANDLERS[url.pathname] ?? MAIL_HANDLERS[url.pathname];
  if (handler !== undefined) {
    if (request.method !== "POST") {
      return new Response("method not allowed", {
        status: 405,
        headers: { allow: "POST", ...PRIVATE },
      });
    }
    if (tabs === null) return page(deskRefusedPage(lang, { kind: "closed" }), 503);
    return handler(tabs, await request.formData().catch(() => new FormData()));
  }
  if (url.pathname === DESK_PATH || url.pathname === `${DESK_PATH}/`) {
    if (!reading)
      return new Response("method not allowed", {
        status: 405,
        headers: { allow: "GET", ...PRIVATE },
      });
    // Until setup is finished, `/admin` is setup (#153); `?tab=` opens the tabs to change a choice.
    if (setup !== null && !url.searchParams.has("tab")) {
      const shown = await showSetup(setup, url);
      if (shown !== null) return shown;
    }
    if (tabs !== null) return showDesk(tabs, url);
    return page(deskPage(lang, { ...shell, tab: url.searchParams.get("tab") }), 200);
  }
  return new Response("not found", { status: 404, headers: PRIVATE });
}
