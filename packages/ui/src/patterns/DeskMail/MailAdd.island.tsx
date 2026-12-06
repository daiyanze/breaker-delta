/** @jsxImportSource preact */
/**
 * "Add people by hand" (#156, board 49), an island only so its button counts
 * the addresses as they are typed ("Add 3 people"). The form posts as it is
 * drawn: the addresses, the edition, the language, how to add them and the
 * box "Each of these people asked to be added", which "Add as confirmed"
 * needs (the pipeline refuses it unticked). Without scripts the button
 * keeps the count it was drawn with.
 *
 * It imports `island.ts` directly, not the runtime's index, so the renderer
 * never reaches its browser bundle.
 */
import type { VNode } from "preact";
import { useState } from "preact/hooks";
import { island } from "../../runtime/island.ts";

export interface MailAddProps {
  id: string;
  action: string;
  text: {
    emails: string;
    edition: string;
    language: string;
    how: string;
    /** "Add {n} people". */
    button: string;
    asked: string;
    note: string;
  };
  editions: readonly { value: string; label: string }[];
  languages: readonly { value: string; label: string }[];
  hows: readonly { value: "confirm" | "confirmed"; label: string; help: string }[];
  /** What was typed before the page was drawn again. */
  value?: { emails: string; edition: string; lang: string; how: string; asked: boolean };
}

/** The lines that hold something: the addresses the button counts. */
export const lines = (text: string) => text.split(/\r?\n/).filter((l) => l.trim() !== "").length;

function MailAdd(props: MailAddProps): VNode {
  const { id, text } = props;
  const [emails, setEmails] = useState(props.value?.emails ?? "");
  const [how, setHow] = useState(props.value?.how ?? props.hows[0]?.value ?? "confirm");
  return (
    <form class="DeskMail-add" method="post" action={props.action}>
      <div class="DeskMail-row DeskMail-top">
        <div class="DeskMail-field DeskMail-grow">
          <label class="DeskMail-label" for={`${id}-emails`}>
            {text.emails}
          </label>
          <textarea
            id={`${id}-emails`}
            name="emails"
            class="DeskMail-control"
            rows={4}
            value={emails}
            onInput={(e) => setEmails((e.currentTarget as HTMLTextAreaElement).value)}
          />
        </div>
        <div class="DeskMail-stack">
          <div class="DeskMail-field">
            <label class="DeskMail-label" for={`${id}-edition`}>
              {text.edition}
            </label>
            <select id={`${id}-edition`} name="edition" class="DeskMail-control">
              {props.editions.map((o) => (
                <option key={o.value} value={o.value} selected={o.value === props.value?.edition}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div class="DeskMail-field">
            <label class="DeskMail-label" for={`${id}-lang`}>
              {text.language}
            </label>
            <select id={`${id}-lang`} name="lang" class="DeskMail-control">
              {props.languages.map((o) => (
                <option key={o.value} value={o.value} selected={o.value === props.value?.lang}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
      <fieldset class="DeskMail-set DeskMail-hows">
        <legend class="DeskMail-label">{text.how}</legend>
        {props.hows.map((h) => (
          <label class="DeskMail-option" key={h.value}>
            <input
              type="radio"
              name="how"
              value={h.value}
              checked={h.value === how}
              onChange={() => setHow(h.value)}
            />
            <span>
              <strong>{h.label}</strong>
              <br />
              <span class="DeskMail-small">{h.help}</span>
            </span>
          </label>
        ))}
        <label class="DeskMail-option">
          <input type="checkbox" name="asked" value="yes" checked={props.value?.asked === true} />
          <span>{text.asked}</span>
        </label>
      </fieldset>
      <div>
        <button type="submit" class="Button">
          {text.button.replace("{n}", lines(emails).toLocaleString("en-US"))}
        </button>
      </div>
      <p class="DeskMail-small">{text.note}</p>
    </form>
  );
}

export default island("MailAdd", MailAdd);
