/** @jsxImportSource preact */
/**
 * The desk's pages under `/admin` (#74). The desk itself is the shell of
 * board 24 (#139): the dark top bar, five tabs and the Settings tab's
 * sign-in option; the other tabs' content comes with their own issues. The
 * sign-in page and the pages that say why the desk did not open are board
 * 45's (#152). Strings: `desk.*`, the shell's under the keys of
 * `design/strings/desk-shell.json`; `signin.*`, the sign-in page's, of
 * `design/strings/desk-signin.json`.
 */
import { type Language, LanguageSchema } from "@bd/contracts";
import type { DeskSignInMethod, DeskTopic } from "@bd/ports";
import {
  DeskBar,
  DeskSetting,
  DeskSignIn,
  type DeskSignInProps,
  type DeskSignInText,
  type DeskTab,
  DeskTabs,
} from "@bd/ui/patterns";
import { ThemeSwitch } from "@bd/ui/primitives";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { LANGUAGE_NAMES, STRINGS, type StringKey, translator } from "../strings/index.ts";
import { type MailPanel, mailTab } from "./desk-mail.tsx";
import {
  correctionsTab,
  type DeskData,
  scansTab,
  settingsTab,
  type TabState,
  topicsTab,
  verdictsTab,
} from "./desk-tabs.tsx";
import { siteHead } from "./head.tsx";

export const DESK_PATH = "/admin";
export const DESK_SIGN_IN_PATH = "/admin/sign-in";
export const DESK_SIGN_OUT_PATH = "/admin/sign-out";
/** Where the top bar's language switch posts (#139). */
export const DESK_LANGUAGE_PATH = "/admin/language";

/** The name in the top bar: board 24 draws the wordmark in every language. */
const WORDMARK = "Breaker Delta";

/** The desk speaks every language, whichever the site publishes. */
const LANGUAGES: readonly Language[] = LanguageSchema.options;

/** The four sign-in methods, in board 24's order, each with its name and help line. */
const METHODS = [
  { method: "local", name: "desk.ac1", help: "desk.ac1H" },
  { method: "password", name: "desk.ac2", help: "desk.ac2H" },
  { method: "access", name: "desk.ac3", help: "desk.ac3H" },
  { method: "proxy", name: "desk.ac4", help: "desk.ac4H" },
] as const satisfies readonly { method: DeskSignInMethod; name: StringKey; help: StringKey }[];

export interface DeskView {
  /** Who is signed in. */
  account: string;
  /** How they got in: the configured sign-in method, which the Settings tab shows picked. */
  method: DeskSignInMethod;
  /** The method has a sign-out (the password's session). */
  canSignOut: boolean;
  /** The tab asked for (`?tab=`); Settings when it names none. */
  tab: string | null;
  /** What the tabs show (#140); null where there is no pipeline to read from. */
  data?: DeskData | null;
  /** The open tab's notice, refused form or preview. */
  state?: TabState;
  /** The topic a merge or a move goes into, for its preview. */
  into?: DeskTopic | null;
  /** Now, epoch ms: the time a correction's preview says. */
  now?: number;
  /** The Mail tab's view and what the last action left (#156); null without a pipeline to ask. */
  mail?: MailPanel | null;
}

/**
 * The theme switch in the desk's top bar (#454): the site's `ThemeSwitch`
 * with its strings, so a choice made here holds on the site and the reverse.
 */
function deskTheme(lang: Language): VNode {
  const t = translator(lang);
  return <ThemeSwitch toDark={t("theme.toDark")} toLight={t("theme.toLight")} />;
}

/**
 * The desk's top bar for a signed-in editor: who, the language and theme
 * switches, sign-out, the way back.
 */
export function deskBar(lang: Language, view: Pick<DeskView, "account" | "canSignOut">): VNode {
  const t = translator(lang);
  return (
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
      theme={deskTheme(lang)}
      {...(view.canSignOut
        ? { signOut: { action: DESK_SIGN_OUT_PATH, label: t("desk.out") } }
        : {})}
      back={{ href: "/", label: t("desk.back") }}
    />
  );
}

/**
 * The desk itself, for a signed-in editor (#139, board 24): the top bar and
 * the five tabs, Settings first, each with its content (#140,
 * `desk-tabs.tsx`). Settings also holds who can open the desk, the
 * configured method picked and its help line; picking another shows that
 * method's help, and nothing is saved: the method is set in the
 * configuration (`DESK_SIGN_IN`). Without data (no pipeline to read from)
 * each tab shows its title and the board's sentence only.
 */
export function deskPage(lang: Language, view: DeskView): VNode {
  const t = translator(lang);
  const tab = (
    id: string,
    label: string,
    title: string,
    note?: string,
    content?: VNode,
    wide?: boolean,
  ) =>
    ({
      id,
      label,
      href: `${DESK_PATH}?tab=${id}`,
      title,
      ...(note === undefined ? {} : { note }),
      ...(content === undefined ? {} : { content }),
      ...(wide === true ? { wide } : {}),
    }) satisfies DeskTab;
  const signIn = (
    <DeskSetting
      id="desk-sign-in"
      label={t("desk.acL")}
      note={t("desk.acH")}
      value={view.method}
      options={METHODS.map((m) => ({ value: m.method, label: t(m.name), help: t(m.help) }))}
    />
  );
  const data = view.data ?? null;
  const selected = view.tab ?? "settings";
  // A notice, refused form or preview belongs to the open tab only.
  const state = (id: string): TabState => (id === selected ? (view.state ?? {}) : {});
  return (
    <Document lang={lang} skip={t("skip.main")} title={t("desk.name")} head={siteHead()}>
      {deskBar(lang, view)}
      <main class="page" id={MAIN_ID} tabIndex={-1}>
        <DeskTabs
          label={t("desk.sub")}
          selected={selected}
          tabs={[
            tab(
              "settings",
              t("desk.t1"),
              t("desk.setT"),
              t("desk.setN"),
              data === null ? signIn : settingsTab(t, data, state("settings"), signIn),
            ),
            tab(
              "verdicts",
              t("desk.verdicts"),
              t("desk.verdicts"),
              t("desk.rvN"),
              data === null ? undefined : verdictsTab(t, lang, data, state("verdicts")),
            ),
            tab(
              "topics",
              t("desk.t3"),
              t("desk.tpT"),
              t("desk.tpN"),
              data === null
                ? undefined
                : topicsTab(t, lang, data, state("topics"), view.into ?? null),
            ),
            tab(
              "corrections",
              t("desk.t4"),
              t("desk.fxT"),
              t("desk.fxN"),
              data === null
                ? undefined
                : correctionsTab(t, lang, data, state("corrections"), view.now ?? 0),
            ),
            tab(
              "scans",
              t("desk.t5"),
              t("desk.rnT"),
              undefined,
              data === null ? undefined : scansTab(t, data, state("scans")),
            ),
            tab(
              "mail",
              t("mail.t6"),
              t("mail.t6"),
              undefined,
              view.mail ? mailTab(t, lang, view.mail) : undefined,
              true,
            ),
          ]}
        />
      </main>
    </Document>
  );
}

/**
 * The sign-in page (#152, board 45), by method and outcome, under the
 * desk's bar with only the name and the language switch:
 *
 * - `password`: the form; `triesLeft` after a wrong try;
 * - `paused`: after too many tries, until `until` (epoch ms), said as a
 *   clock time in `timeZone`, the site's (`SiteMeta.timeZone`);
 * - `in`: this machine, Cloudflare Access or a sign-in proxy let the
 *   editor in: who they are, and the button that goes to the desk.
 */
export type SignInView =
  | { kind: "password"; triesLeft: number | null }
  | { kind: "paused"; until: number; timeZone: string }
  | { kind: "in"; method: Exclude<DeskSignInMethod, "password">; account: string };

export type Refusal =
  | { kind: "not-this-machine" }
  | { kind: "unlisted"; account: string }
  | { kind: "closed" };

/** `HH:MM` in `timeZone`; in UTC when the zone is not one the runtime knows. */
export function clockIn(at: number, timeZone: string): string {
  const format = (zone: string) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date(at));
  try {
    return format(timeZone);
  } catch {
    return format("UTC");
  }
}

/** A sentence that names someone, split around its `{account}` so the name is drawn strong. */
function naming(
  lang: Language,
  key: "signin.cf" | "signin.px" | "signin.nl",
  account: string,
): DeskSignInText {
  const [before = "", after = ""] = STRINGS[lang][key].split("{account}");
  return [before, account, after];
}

function signInDocument(lang: Language, content: DeskSignInProps): VNode {
  const t = translator(lang);
  return (
    <Document lang={lang} skip={t("skip.main")} title={t("desk.name")} head={siteHead()}>
      <DeskBar
        name={t("signin.bar")}
        plain
        language={{
          label: t("signin.lang"),
          action: DESK_LANGUAGE_PATH,
          field: "lang",
          options: LANGUAGES.map((l) => ({
            lang: l,
            name: LANGUAGE_NAMES[l],
            current: l === lang,
          })),
        }}
        theme={deskTheme(lang)}
      />
      <main class="page" id={MAIN_ID} tabIndex={-1}>
        <DeskSignIn {...content} />
      </main>
    </Document>
  );
}

/** The sign-in page: the password form and its outcomes, or who the method let in. */
export function deskSignInPage(lang: Language, view: SignInView): VNode {
  const t = translator(lang);
  const password = {
    action: DESK_SIGN_IN_PATH,
    field: "password",
    label: t("signin.pw"),
    button: t("signin.open"),
  };
  const title = t("signin.open");
  switch (view.kind) {
    case "password":
      return signInDocument(lang, {
        title,
        intro: t("signin.intro"),
        password: { ...password, invalid: view.triesLeft !== null },
        ...(view.triesLeft === null ? {} : { alert: t("signin.wrong", { left: view.triesLeft }) }),
        note: t("signin.forgot"),
      });
    case "paused":
      return signInDocument(lang, {
        title,
        password: { ...password, paused: true },
        alert: t("signin.many", { time: clockIn(view.until, view.timeZone) }),
        note: t("signin.forgot"),
      });
    case "in":
      return signInDocument(lang, {
        title,
        message:
          view.method === "local"
            ? t("signin.local")
            : naming(lang, view.method === "access" ? "signin.cf" : "signin.px", view.account),
        go: { href: DESK_PATH, text: t("signin.go") },
      });
  }
}

/** Why the desk did not open: one sentence, or the failure and whom to ask; no way in. */
export function deskRefusedPage(lang: Language, refusal: Refusal): VNode {
  const t = translator(lang);
  const title = t("signin.open");
  switch (refusal.kind) {
    case "not-this-machine":
      return signInDocument(lang, { title, message: t("signin.localx") });
    case "unlisted":
      return signInDocument(lang, {
        title,
        alert: naming(lang, "signin.nl", refusal.account),
        note: t("signin.ask"),
      });
    case "closed":
      return signInDocument(lang, { title, message: t("desk.closed") });
  }
}
