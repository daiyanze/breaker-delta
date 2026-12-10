/** @jsxImportSource preact */
/**
 * The page a link in an email lands on (#145, boards 30 and 31: "You are
 * unsubscribed."; #148, boards 36 to 38: "You are in.", "That link has
 * expired." and, after its button, "Sent."): the page's title, then a band under a heavy rule with a
 * mascot in the rail and, beside it, a heading, a paragraph that says what
 * happened, one that says what else the reader can do, the buttons that do
 * it, and a link to the front page. The page passes finished text; each
 * button is a form that posts to the address the page gives, with the
 * hidden fields it gives (the subscription backend's, #81), so nothing here
 * runs a script or knows what the buttons do. Styles: `MailAnswer.css`.
 */
import type { VNode } from "preact";
import { Button } from "../../primitives/Button/Button.tsx";
import { Mascot, type MascotProps } from "../Mascot/Mascot.tsx";

export interface MailAnswerAction {
  /** Where the button's form posts. */
  action: string;
  /** The button's text, what it does: "Get the weekly edition instead". */
  text: string;
  /** Hidden fields the form posts with it, name to value. */
  fields?: Readonly<Record<string, string>>;
  /** The page's one main action (`Button`'s `solid`); the default outline otherwise. */
  solid?: boolean;
}

export interface MailAnswerProps {
  /** Unique on the page; the heading's id is `mail-answer-<id>`. */
  id: string;
  /** The page's one `h1`: "You are unsubscribed." */
  title: string;
  /** The band's heading: "Breaker the gull has stopped delivering." */
  heading: string;
  /** What happened, the larger paragraph. */
  lead: string;
  /** What else the reader can do, in `ink-2`. */
  note?: string;
  /** The buttons, in order. */
  actions?: readonly MailAnswerAction[];
  /** The link under them: "Go to the front page". */
  home: { href: string; text: string };
  /** The rail's drawing: a mascot and its pose, and its label if the text does not say it. */
  mascot: MascotProps;
}

export function MailAnswer(props: MailAnswerProps): VNode {
  const headingId = `mail-answer-${props.id}`;
  const actions = props.actions ?? [];
  return (
    <div class="MailAnswer">
      <h1 class="MailAnswer-title">{props.title}</h1>
      <section class="MailAnswer-band" aria-labelledby={headingId}>
        <div class="MailAnswer-art">
          <Mascot {...props.mascot} />
        </div>
        <div class="MailAnswer-body">
          <h2 class="MailAnswer-heading" id={headingId}>
            {props.heading}
          </h2>
          <p class="MailAnswer-lead">{props.lead}</p>
          {props.note === undefined ? null : <p class="MailAnswer-note">{props.note}</p>}
          {actions.length === 0 ? null : (
            <div class="MailAnswer-actions">
              {actions.map((a) => (
                <form key={a.text} class="MailAnswer-action" method="post" action={a.action}>
                  {Object.entries(a.fields ?? {}).map(([name, value]) => (
                    <input key={name} type="hidden" name={name} value={value} />
                  ))}
                  <Button type="submit" {...(a.solid === true ? { variant: "solid" } : {})}>
                    {a.text}
                  </Button>
                </form>
              ))}
            </div>
          )}
          <a class="MailAnswer-home" href={props.home.href}>
            {props.home.text}
          </a>
        </div>
      </section>
    </div>
  );
}
