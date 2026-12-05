/** @jsxImportSource preact */
/**
 * The desk's pages under `/admin` (#74). The desk itself is the shell of
 * board 24 (#139): the dark top bar, five tabs and the Settings tab's
 * sign-in option; the other tabs' content comes with their own issues. The
 * password form and the page that says why the desk did not open are still
 * one band with the desk's name, until the sign-in page (#152). Strings:
 * `desk.*`, the shell's under the keys of `design/strings/desk-shell.json`.
 */
import type { Language } from "@bd/contracts";
import type { DeskSignInMethod } from "@bd/ports";
import { Band, DeskBar, DeskSetting, type DeskTab, DeskTabs } from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { LANGUAGE_NAMES, type StringKey, translator } from "../strings/index.ts";
import { siteHead } from "./head.tsx";

export const DESK_PATH = "/admin";
export const DESK_SIGN_IN_PATH = "/admin/sign-in";
export const DESK_SIGN_OUT_PATH = "/admin/sign-out";
/** Where the top bar's language switch posts (#139). */
export const DESK_LANGUAGE_PATH = "/admin/language";

/** The name in the top bar: board 24 draws the wordmark in every language. */
const WORDMARK = "Breaker Delta";

const LANGUAGES: readonly Language[] = ["en", "zh", "ja"];

/** The four sign-in methods, in board 24's order, each with its name and help line. */
const METHODS = [
  { method: "local", name: "desk.ac1", help: "desk.ac1H" },
  { method: "password", name: "desk.ac2", help: "desk.ac2H" },
  { method: "access", name: "desk.ac3", help: "desk.ac3H" },
  { method: "proxy", name: "desk.ac4", help: "desk.ac4H" },
] as const satisfies readonly { method: DeskSignInMethod; name: StringKey; help: StringKey }[];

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

export interface DeskView {
  /** Who is signed in. */
  account: string;
  /** How they got in: the configured sign-in method, which the Settings tab shows picked. */
  method: DeskSignInMethod;
  /** The method has a sign-out (the password's session). */
  canSignOut: boolean;
  /** The tab asked for (`?tab=`); Settings when it names none. */
  tab: string | null;
}

/**
 * The desk itself, for a signed-in editor (#139, board 24): the top bar and
 * the five tabs, Settings first. Settings holds who can open the desk, the
 * configured method picked and its help line; picking another shows that
 * method's help, and nothing is saved: the method is set in the
 * configuration (`DESK_SIGN_IN`). The other tabs show their title and the
 * board's sentence; their content is #140's and later issues'.
 */
export function deskPage(lang: Language, view: DeskView): VNode {
  const t = translator(lang);
  const tab = (id: string, label: string, title: string, note?: string, content?: VNode) =>
    ({
      id,
      label,
      href: `${DESK_PATH}?tab=${id}`,
      title,
      ...(note === undefined ? {} : { note }),
      ...(content === undefined ? {} : { content }),
    }) satisfies DeskTab;
  const signIn = (
    <>
      <p>
        <a href="/admin/settings">{t("desk.settings")}</a>
      </p>
      <DeskSetting
        id="desk-sign-in"
        label={t("desk.acL")}
        note={t("desk.acH")}
        value={view.method}
        options={METHODS.map((m) => ({ value: m.method, label: t(m.name), help: t(m.help) }))}
      />
    </>
  );
  const verdicts = (
    <p>
      <a href="/admin/verdicts">{t("desk.verdicts")}</a>
    </p>
  );
  return (
    <Document lang={lang} skip={t("skip.main")} title={t("desk.name")} head={siteHead()}>
      <DeskBar
        name={WORDMARK}
        sub={t("desk.sub")}
        signedIn={t("desk.signed", { account: view.account })}
        language={{
          label: t("desk.langLabel"),
          action: DESK_LANGUAGE_PATH,
          field: "lang",
          options: LANGUAGES.map((l) => ({
            lang: l,
            name: LANGUAGE_NAMES[l],
            current: l === lang,
          })),
        }}
        {...(view.canSignOut
          ? { signOut: { action: DESK_SIGN_OUT_PATH, label: t("desk.out") } }
          : {})}
        back={{ href: "/", label: t("desk.back") }}
      />
      <main class="page" id={MAIN_ID} tabIndex={-1}>
        <DeskTabs
          label={t("desk.sub")}
          selected={view.tab ?? "settings"}
          tabs={[
            tab("settings", t("desk.t1"), t("desk.setT"), t("desk.setN"), signIn),
            tab("verdicts", t("desk.verdicts"), t("desk.verdicts"), t("desk.rvN"), verdicts),
            tab("topics", t("desk.t3"), t("desk.tpT"), t("desk.tpN")),
            tab("corrections", t("desk.t4"), t("desk.fxT"), t("desk.fxN")),
            tab("scans", t("desk.t5"), t("desk.rnT")),
          ]}
        />
      </main>
    </Document>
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
