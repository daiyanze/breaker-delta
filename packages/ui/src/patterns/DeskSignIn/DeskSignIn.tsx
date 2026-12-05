/** @jsxImportSource preact */
/**
 * The desk's sign-in page (#152, board 45): Delta the cat sitting on the
 * left and, beside it, the heading "Open the desk" over whatever the
 * sign-in method and its outcome call for. Board 45: "Only the middle of
 * the page changes; the bar, the cat and the layout stay." So one
 * component draws every state, from the parts the page passes:
 *
 * - the password method: a short intro, the password field and its
 *   button, and the note that the password is in the configuration file;
 *   after a wrong try the field is marked invalid and the failure is
 *   said under it; while sign-in is paused there is no field and the
 *   button is shown disabled;
 * - this machine, Cloudflare Access, a sign-in proxy: the sentence that
 *   says who is signed in, and the button that goes to the desk;
 * - a refusal: its one sentence, or a failure and what to do about it.
 *
 * A failure is `red` words with the warning icon before them, read out at
 * once (`role="alert"`). The page's own tree holds no SVG: the cat is in a
 * shadow root and the icon is a CSS mask (see `Cat` and `DeskSignIn.css`). The password is a plain form that posts to the
 * address the page gives: not an island. Styles: `DeskSignIn.css`.
 */
import type { VNode } from "preact";
import { Button } from "../../primitives/Button/Button.tsx";
import { CLIENT } from "../../runtime/Document.tsx";
import { Mascot } from "../Mascot/Mascot.tsx";

/**
 * A finished sentence, or one that names someone: `[before, name, after]`,
 * the name drawn strong ("Signed in through your proxy as **editor**.").
 */
export type DeskSignInText = string | readonly [before: string, name: string, after: string];

export interface DeskSignInPassword {
  /** Where the form posts, and the name of the field that holds the password. */
  action: string;
  field: string;
  /** The field's label, "Desk password". */
  label: string;
  /** The button's text, "Open the desk". */
  button: string;
  /** The last try was wrong: the field is marked invalid; `alert` says why. */
  invalid?: boolean;
  /** Sign-in is paused: no field, and the button shown but disabled; `alert` says until when. */
  paused?: boolean;
}

export interface DeskSignInProps {
  /** The page's one `h1`, "Open the desk". */
  title: string;
  /** Under it, in `ink-2`: what the desk is. */
  intro?: string;
  /** A plain sentence: who is signed in, or why the desk does not open here. */
  message?: DeskSignInText;
  /** The password form. */
  password?: DeskSignInPassword;
  /** A failure, in `red`: under the field when there is a form. */
  alert?: DeskSignInText;
  /** The button that goes to the desk (a link), for the methods without a password. */
  go?: { href: string; text: string };
  /** Last, in small `ink-2` type: where the password is, or whom to ask. */
  note?: string;
}

const ALERT_ID = "desk-sign-in-alert";

function text(t: DeskSignInText): VNode | string {
  if (typeof t === "string") return t;
  return (
    <>
      {t[0]}
      <strong>{t[1]}</strong>
      {t[2]}
    </>
  );
}

/** The warning icon is the alert's `::before` (`DeskSignIn.css`), so the page holds no SVG of its own. */
function Alert(props: { text: DeskSignInText }): VNode {
  return (
    <p class="DeskSignIn-alert" id={ALERT_ID} role="alert">
      <span>{text(props.text)}</span>
    </p>
  );
}

/**
 * Delta, drawn in a shadow root (declarative, so no script) that links the
 * same stylesheet: the drawing takes the page's theme through the
 * inherited colour variables, and the page's own tree holds no SVG.
 */
function Cat(): VNode {
  return (
    <div class="DeskSignIn-cat" data-mascot="delta">
      <template {...{ shadowrootmode: "open" }}>
        <link rel="stylesheet" href={CLIENT.css} />
        <div class="DeskSignIn-drawing">
          <Mascot mascot="delta" pose="sitting" />
        </div>
      </template>
    </div>
  );
}

export function DeskSignIn(props: DeskSignInProps): VNode {
  const { password } = props;
  const alert = props.alert === undefined ? null : <Alert text={props.alert} />;
  return (
    <div class="DeskSignIn">
      <div class="DeskSignIn-art">
        <Cat />
      </div>
      <div class="DeskSignIn-body">
        <h1 class="DeskSignIn-title">{props.title}</h1>
        {props.intro === undefined ? null : <p class="DeskSignIn-intro">{props.intro}</p>}
        {props.message === undefined ? null : (
          <p class="DeskSignIn-message">{text(props.message)}</p>
        )}
        {password === undefined ? (
          alert
        ) : (
          <form class="DeskSignIn-form" method="post" action={password.action}>
            {password.paused === true ? null : (
              <label class="DeskSignIn-label">
                {password.label}
                <input
                  class="DeskSignIn-field"
                  type="password"
                  name={password.field}
                  autocomplete="current-password"
                  required
                  {...(password.invalid === true && alert !== null
                    ? { "aria-invalid": "true", "aria-describedby": ALERT_ID }
                    : {})}
                />
              </label>
            )}
            {alert}
            <Button
              type="submit"
              variant="solid"
              {...(password.paused === true ? { disabled: true } : {})}
            >
              {password.button}
            </Button>
          </form>
        )}
        {props.go === undefined ? null : (
          <Button href={props.go.href} variant="solid">
            {props.go.text}
          </Button>
        )}
        {props.note === undefined ? null : <p class="DeskSignIn-note">{props.note}</p>}
      </div>
    </div>
  );
}
