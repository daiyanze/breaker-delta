/** @jsxImportSource preact */
/**
 * The desk's pages under `/admin` (#74): the frame the desk shell (#139) and
 * the sign-in page (#152) will replace with their components. For now, one
 * band with the desk's name: the signed-in page, the password form, and the
 * page that says why the desk did not open. Strings: `desk.*`.
 */
import type { Language } from "@bd/contracts";
import { Band } from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { translator } from "../strings/index.ts";
import { siteHead } from "./head.tsx";

export const DESK_PATH = "/admin";
export const DESK_SIGN_IN_PATH = "/admin/sign-in";
export const DESK_SIGN_OUT_PATH = "/admin/sign-out";

function deskDocument(lang: Language, children: VNode): VNode {
  const t = translator(lang);
  return (
    <Document lang={lang} skip={t("skip.main")} title={t("desk.name")} head={siteHead()}>
      <main class="page" id={MAIN_ID} tabIndex={-1}>
        <Band id="desk" name={t("desk.name")} note={t("desk.intro")}>
          {children}
        </Band>
      </main>
    </Document>
  );
}

/** The desk itself, for a signed-in editor. Its tabs come with #139 and #140. */
export function deskPage(lang: Language, account: string, canSignOut: boolean): VNode {
  const t = translator(lang);
  return deskDocument(
    lang,
    <>
      <p>{t("desk.signed", { account })}</p>
      <p>
        <a href="/admin/verdicts">{t("desk.verdicts")}</a>
      </p>
      <p>
        <a href="/admin/settings">{t("desk.settings")}</a>
      </p>
      {canSignOut ? (
        <form method="post" action={DESK_SIGN_OUT_PATH}>
          <button type="submit">{t("desk.out")}</button>
        </form>
      ) : null}
      <p>
        <a href="/">{t("desk.back")}</a>
      </p>
    </>,
  );
}

/** What the last password attempt said, if anything. */
export type SignInNotice =
  | { kind: "wrong"; triesLeft: number }
  | { kind: "paused"; until: number }
  | null;

/** `HH:MM UTC`: the site does not know the editor's time zone. */
function clock(at: number): string {
  return `${new Date(at).toISOString().slice(11, 16)} UTC`;
}

/** The password method's form (#152 draws the real one). */
export function deskSignInPage(lang: Language, notice: SignInNotice): VNode {
  const t = translator(lang);
  return deskDocument(
    lang,
    <>
      {notice?.kind === "wrong" ? (
        <p role="alert">{t("desk.wrong", { left: notice.triesLeft })}</p>
      ) : null}
      {notice?.kind === "paused" ? (
        <p role="alert">{t("desk.paused", { time: clock(notice.until) })}</p>
      ) : null}
      <form method="post" action={DESK_SIGN_IN_PATH}>
        <label>
          {t("desk.password")}{" "}
          <input type="password" name="password" autocomplete="current-password" required />
        </label>{" "}
        <button type="submit">{t("desk.open")}</button>
      </form>
      <p>{t("desk.forgot")}</p>
    </>,
  );
}

export type Refusal =
  | { kind: "not-this-machine" }
  | { kind: "unlisted"; account: string }
  | { kind: "closed" };

/** Why the desk did not open, in one or two sentences. */
export function deskRefusedPage(lang: Language, refusal: Refusal): VNode {
  const t = translator(lang);
  const body =
    refusal.kind === "not-this-machine" ? (
      <p>{t("desk.local")}</p>
    ) : refusal.kind === "unlisted" ? (
      <>
        <p>{t("desk.unlisted", { account: refusal.account })}</p>
        <p>{t("desk.ask")}</p>
      </>
    ) : (
      <p>{t("desk.closed")}</p>
    );
  return deskDocument(lang, body);
}
