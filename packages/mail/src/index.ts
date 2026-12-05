/**
 * `@bd/mail` (ADR 0020, section 7): the emails, written with React and
 * rendered with React Email. One function per template, each returning the
 * HTML and the text version. Only `apps/pipeline` imports this package; React
 * never reaches a browser.
 */
import { render } from "@react-email/render";
import { createElement } from "react";
import { Confirm, type ConfirmData } from "./Confirm.tsx";

export type { ConfirmData, ConfirmStrings } from "./Confirm.tsx";

/** The text version keeps a heading as the string table wrote it, not in capitals. */
const KEEP_CASE = (["h1", "h2", "h3"] as const).map((selector) => ({
  selector,
  options: { uppercase: false },
}));

export interface Rendered {
  html: string;
  text: string;
}

/** The "confirm subscription" email. Every piece of text it shows is in `data`. */
export async function renderConfirm(data: ConfirmData): Promise<Rendered> {
  const email = createElement(Confirm, { data });
  const [html, text] = await Promise.all([
    render(email),
    render(email, { plainText: true, htmlToTextOptions: { selectors: KEEP_CASE } }),
  ]);
  return { html, text };
}
