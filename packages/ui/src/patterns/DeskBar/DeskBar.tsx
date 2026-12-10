/** @jsxImportSource preact */
/**
 * The desk's top bar (#139, board 24): a dark band across the page with the
 * name, "the desk", who is signed in, the language switch, sign-out where
 * the sign-in method has one, and the link back to the site. On the
 * sign-in page (#152, board 45) only the name and the language switch.
 *
 * The language switch is in-page, unlike the public site's `LanguageMenu`
 * (DeskTabs README: "管理端在页面内切换英文、中文、日文，记住选择"): a
 * drop-down (`MENU_ATTRIBUTE`, a `<details>`, so it opens without
 * JavaScript) holding one form whose buttons post the language picked; the
 * server remembers it and draws the desk again in it. Not an island
 * itself: beside the language switch it holds the page's theme switch
 * (#454), passed as `theme`, the same `ThemeSwitch` island and stored key
 * as the public site's, so one choice holds on both. Styles: `DeskBar.css`.
 */
import type { ComponentChildren, VNode } from "preact";
import { MENU_ATTRIBUTE } from "../../runtime/menu.ts";

export interface DeskLanguage {
  /** The value the form posts, a BCP 47 tag (also the button's `lang`). */
  lang: string;
  /** The language's own name for itself: English, 中文, 日本語. */
  name: string;
  /** The desk's language now. */
  current: boolean;
}

export interface DeskBarProps {
  /**
   * The name, "Breaker Delta"; on the sign-in page (#152, board 45) the
   * whole of it, "Breaker Delta, the desk", with no `sub`.
   */
  name: string;
  /** Beside it, "the desk", in the page's language; left out on the sign-in page. */
  sub?: string;
  /**
   * Who is signed in, a finished sentence: "Signed in as editor@example.org";
   * left out where nobody is yet (the sign-in page).
   */
  signedIn?: string;
  language: {
    /** The switch's accessible name, "Desk language". */
    label: string;
    /** Where the form posts, and the name of the field that holds the language. */
    action: string;
    field: string;
    options: readonly DeskLanguage[];
  };
  /**
   * The theme switch after the language switch (#454): the page passes
   * `ThemeSwitch`, as the site's strip does; the bar draws it in its own
   * light outline.
   */
  theme?: ComponentChildren;
  /** The sign-out form; left out when the sign-in method has none (the editor signs out elsewhere). */
  signOut?: { action: string; label: string };
  /** The link back to the public site; left out on the sign-in page, as board 45 draws it. */
  back?: { href: string; label: string };
  /**
   * Leaves out the globe before the language's name: board 45's sign-in
   * bar draws none.
   */
  plain?: boolean;
  /**
   * Starts with the language list open. The list opens by a click, so the
   * catalog gives its open state as this prop; pages leave it out.
   */
  open?: boolean;
}

export function DeskBar(props: DeskBarProps): VNode {
  const { language } = props;
  const current = language.options.find((o) => o.current);
  return (
    <div class="DeskBar">
      <header class="DeskBar-bar">
        <div class="DeskBar-wrap">
          <span class="DeskBar-name">{props.name}</span>
          {props.sub === undefined ? null : <span class="DeskBar-sub">{props.sub}</span>}
          {props.signedIn === undefined ? null : (
            <span class="DeskBar-signed">{props.signedIn}</span>
          )}
          <details
            class="DeskBar-language"
            {...{ [MENU_ATTRIBUTE]: "" }}
            open={props.open === true}
          >
            <summary class="DeskBar-button" aria-label={language.label}>
              {props.plain === true ? null : (
                <svg class="DeskBar-icon" viewBox="0 0 18 18" aria-hidden="true">
                  <circle cx="9" cy="9" r="7" />
                  <path d="M2 9 H16 M9 2 C5.5 5.5 5.5 12.5 9 16 C12.5 12.5 12.5 5.5 9 2" />
                </svg>
              )}
              {current === undefined ? null : <span>{current.name}</span>}
            </summary>
            <form class="DeskBar-languages" method="post" action={language.action}>
              {language.options.map((o) => (
                <button
                  key={o.lang}
                  class="DeskBar-pick"
                  type="submit"
                  name={language.field}
                  value={o.lang}
                  lang={o.lang}
                  aria-pressed={o.current ? "true" : "false"}
                >
                  {o.name}
                </button>
              ))}
            </form>
          </details>
          {props.theme === undefined ? null : <span class="DeskBar-theme">{props.theme}</span>}
          {props.signOut === undefined ? null : (
            <form class="DeskBar-out" method="post" action={props.signOut.action}>
              <button class="DeskBar-link" type="submit">
                {props.signOut.label}
              </button>
            </form>
          )}
          {props.back === undefined ? null : (
            <a class="DeskBar-link" href={props.back.href}>
              {props.back.label}
            </a>
          )}
        </div>
      </header>
    </div>
  );
}
