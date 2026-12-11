/**
 * The subscribe form's props and its one rule (#145), shared by the server
 * part (`SubscribeForm.tsx`) and the island (`SubscribeForm.island.tsx`).
 * No JSX and no browser API, so the island's bundle takes only this.
 */

/**
 * The server's answer to the last post of the form (#81 decides it and
 * renders the page with it). Every text is finished text in the page's
 * language.
 */
export type SubscribeAnswer =
  /** A link was sent: the form is replaced by this message. */
  | {
      kind: "sent";
      /** The message's first words, in bold: "Check your inbox." */
      title: string;
      /** The rest: "We sent a link to … within 48 hours …". */
      text: string;
      /** Back to an empty form: "Use a different address". */
      again: { href: string; text: string };
    }
  /** The address is not an email address (the server's own check, for a browser without scripts). */
  | { kind: "invalid" }
  /** The address is confirmed and active. */
  | {
      kind: "already";
      /** "… already gets the morning edition. Nothing more to do." */
      text: string;
      /** A second form that posts the address to `action`; left out, no button. */
      resend?: { action: string; text: string };
    }
  /** Network or server failure: the address stays in the field. */
  | {
      kind: "failed";
      /** "We could not save your address. It is still in the box. …" */
      text: string;
      /** The button's text in its place: "Try again". */
      retry: string;
    };

/** What the form shows; `resting` before anything is sent. */
export type SubscribeState = "resting" | "sending" | SubscribeAnswer["kind"];

export interface SubscribeFormProps {
  /** The field's id, unique on the page; the message's id is `<id>-message`. */
  id: string;
  /** Where the form posts. */
  action: string;
  /** The field's label, the heading line: "One email a day, with the new waves." */
  label: string;
  /** The field's placeholder, an example address. */
  placeholder: string;
  /** The button's text: "Subscribe". */
  button: string;
  /** The button's text while the form is being sent: "Sending…". */
  sending: string;
  /** The message when the address is not complete, checked on submit. */
  invalid: string;
  /** The address the reader typed, kept in the field with an answer. */
  value?: string;
  /**
   * The bot check's time (#81): when the page was rendered, epoch ms as
   * text, posted back as the hidden field `since`. The site sets it to now
   * on a page from a cache (#554), matching this field's markup. Unsigned,
   * so it stops only naive bots that post the form as served at once. Left
   * out, no field.
   */
  since?: string;
  /**
   * The bot check's trap (#81): the label of a text field `website` that is
   * off the screen and out of the tab order, so a person leaves it empty
   * and a bot that fills every field does not. Left out, no field.
   */
  trap?: string;
  /** A short link to the privacy policy, inside the form (#81, from #87). */
  privacy?: { href: string; text: string };
  /**
   * Breaker carrying a letter at the end of the heading line (the landing
   * page, ADR 0026 section 12): what the drawing is, read out in its place
   * ("Breaker the gull, carrying a letter"). Left out, no drawing. In the
   * `sent` state the flying gull takes its place: one mascot at a time.
   */
  art?: string;
  /**
   * What to subscribe to, when there is more than one (the landing page with
   * two or more live beats, ADR 0026 section 5): a select posted as `name`,
   * before the field. Left out, no select: the form subscribes to the one
   * there is.
   */
  choice?: {
    /** The select's label: "Beat". */
    label: string;
    /** The field's name in the post: "beat". */
    name: string;
    options: readonly { value: string; label: string }[];
    /** The option chosen; the first when left out. */
    value?: string;
  };
  /** The server's answer to the last post; left out on a page that answers none. */
  answer?: SubscribeAnswer;
  /**
   * Starts as being sent, the state a press of the button reaches (the
   * catalog's `sending`); pages leave it out.
   */
  start?: "sending";
}

/** The island's props: everything but the `sent` answer, which the server part draws. */
export type SubscribeFieldProps = Omit<SubscribeFormProps, "answer"> & {
  answer?: Exclude<SubscribeAnswer, { kind: "sent" }>;
};

/**
 * Whether `text` is a whole email address: something, one `@`, and a
 * domain of at least two labels with no empty one ("reader@example.com",
 * not "reader@example" or "reader@.com"). Looser than a mail server and
 * stricter than the browser's `type="email"`, which takes "reader@example";
 * the server checks again (#81). Spaces around it are ignored, as the
 * browser drops them from an email field.
 */
export function isEmailAddress(text: string): boolean {
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(text.trim());
}

/** What a press of the button leads to, for what is in the field. */
export function onSubmit(value: string): "invalid" | "sending" {
  return isEmailAddress(value) ? "sending" : "invalid";
}
