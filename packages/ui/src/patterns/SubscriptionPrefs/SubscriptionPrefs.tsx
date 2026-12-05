/** @jsxImportSource preact */
/**
 * The subscription preferences page's content (#149, boards 39 and 40):
 * where a subscriber changes how often the editions come. A link in an
 * email ("Switch to weekly", "Switch to daily") or the confirmation page's
 * button has already made the change when the page shows, so it opens with
 * a yellow notice that says what changed and when the next email arrives,
 * with a button to undo it. Under it the page's title, a band with Breaker
 * standing in the rail and, beside him, a heading, who the page is for, one
 * form with the three editions (every morning, every Monday, not at all) as
 * native radio options, the emails' language and a save button, and a line
 * on why there is no password.
 *
 * Nothing here runs a script or knows what the forms do: the undo form and
 * the save form post to the addresses the page passes, with the hidden
 * fields it passes (the link's token), to the subscription backend (#81),
 * which serves the route, reads the token and makes the change. The save
 * form posts `edition` (one of the options' values) and `language`.
 * Styles: `SubscriptionPrefs.css`.
 */
import type { VNode } from "preact";
import { Button } from "../../primitives/Button/Button.tsx";
import { Mascot, type MascotProps } from "../Mascot/Mascot.tsx";

/** A form's address and its hidden fields, name to value (the link's token). */
export interface SubscriptionPrefsForm {
  action: string;
  fields?: Readonly<Record<string, string>>;
}

/** One of the three editions. */
export interface SubscriptionPrefsOption {
  /** What the form posts as `edition`: `daily`, `weekly` or `none`. */
  value: string;
  /** Its name, in bold: "Every Monday". */
  title: string;
  /** What it brings, under the name: "Weekly at 08:00: …". */
  text: string;
}

export interface SubscriptionPrefsProps {
  /** Unique on the page: the heading's id is `subscription-prefs-<id>`, the list's `…-<id>-language`. */
  id: string;
  /** The page's one `h1`: "Your editions." */
  title: string;
  /** The yellow notice: what just changed and when the next email arrives, and the undo button. */
  notice: { text: string; undo: SubscriptionPrefsForm & { text: string } };
  /** The band's heading: "How often Breaker the gull visits". */
  heading: string;
  /** Who the page is for, under the heading: "For reader@example.com. …". */
  note: string;
  /** Where the save form posts, and its hidden fields. */
  form: SubscriptionPrefsForm;
  /** The three editions under their group's name ("Edition"), and the value chosen now. */
  editions: { legend: string; options: readonly SubscriptionPrefsOption[]; chosen: string };
  /** The emails' language: its label, each language (`value` is what the form posts, `lang` its BCP 47 tag), and the one chosen. */
  language: {
    label: string;
    options: readonly { value: string; text: string; lang: string }[];
    chosen: string;
  };
  /** The save button's text: "Save my choice". */
  save: string;
  /** The line under the form: why there is no password. */
  footnote: string;
  /** The rail's drawing: Breaker standing; leave its `label` out when the heading names him. */
  mascot: MascotProps;
}

export function SubscriptionPrefs(props: SubscriptionPrefsProps): VNode {
  const headingId = `subscription-prefs-${props.id}`;
  const languageId = `${headingId}-language`;
  const { undo } = props.notice;
  return (
    <div class="SubscriptionPrefs">
      <h1 class="SubscriptionPrefs-title">{props.title}</h1>
      <section class="SubscriptionPrefs-band" aria-labelledby={headingId}>
        <div class="SubscriptionPrefs-art">
          <Mascot {...props.mascot} />
        </div>
        <div class="SubscriptionPrefs-body">
          <div class="SubscriptionPrefs-notice" role="status">
            <p class="SubscriptionPrefs-change">{props.notice.text}</p>
            <form class="SubscriptionPrefs-undo" method="post" action={undo.action}>
              {hidden(undo.fields)}
              <button type="submit" class="SubscriptionPrefs-undo-button">
                {undo.text}
              </button>
            </form>
          </div>
          <h2 class="SubscriptionPrefs-heading" id={headingId}>
            {props.heading}
          </h2>
          <p class="SubscriptionPrefs-note">{props.note}</p>
          <form class="SubscriptionPrefs-form" method="post" action={props.form.action}>
            {hidden(props.form.fields)}
            <fieldset class="SubscriptionPrefs-editions">
              <legend class="SubscriptionPrefs-legend">{props.editions.legend}</legend>
              {props.editions.options.map((o) => (
                <label key={o.value} class="SubscriptionPrefs-option">
                  <input
                    class="SubscriptionPrefs-radio"
                    type="radio"
                    name="edition"
                    value={o.value}
                    checked={o.value === props.editions.chosen}
                  />
                  <span class="SubscriptionPrefs-option-text">
                    <strong class="SubscriptionPrefs-option-title">{o.title}</strong>
                    <span class="SubscriptionPrefs-option-about">{o.text}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <label class="SubscriptionPrefs-label" for={languageId}>
              {props.language.label}
            </label>
            <select class="SubscriptionPrefs-language" id={languageId} name="language">
              {props.language.options.map((o) => (
                <option
                  key={o.value}
                  value={o.value}
                  lang={o.lang}
                  selected={o.value === props.language.chosen}
                >
                  {o.text}
                </option>
              ))}
            </select>
            <Button type="submit" variant="solid">
              {props.save}
            </Button>
          </form>
          <p class="SubscriptionPrefs-footnote">{props.footnote}</p>
        </div>
      </section>
    </div>
  );
}

function hidden(fields: Readonly<Record<string, string>> | undefined) {
  return Object.entries(fields ?? {}).map(([name, value]) => (
    <input key={name} type="hidden" name={name} value={value} />
  ));
}
