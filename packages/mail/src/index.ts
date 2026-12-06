/**
 * `@bd/mail` (ADR 0020, section 7): the emails, written with React and
 * rendered with React Email. One function per template, each returning the
 * HTML and the text version. Only `apps/pipeline` imports this package; React
 * never reaches a browser.
 */
import { render } from "@react-email/render";
import type { ReactElement } from "react";
import { createElement } from "react";
import { Confirm, type ConfirmData } from "./Confirm.tsx";
import { Morning, type MorningData } from "./Morning.tsx";
import { Announcement } from "./templates/Announcement.tsx";
import { Correction, type CorrectionData } from "./templates/Correction.tsx";
import { Letter, type LetterData } from "./templates/Letter.tsx";
import { Notice, type NoticeData } from "./templates/Notice.tsx";
import { Weekly, type WeeklyData } from "./Weekly.tsx";

export type { ConfirmData, ConfirmStrings } from "./Confirm.tsx";
export type { MorningData, WaveLine } from "./Morning.tsx";
export type { Frame, Link } from "./Shell.tsx";
export type { BodyBlock, Inline } from "./templates/Body.tsx";
export { parseBody } from "./templates/Body.tsx";
export type { CorrectionData } from "./templates/Correction.tsx";
export {
  FIELD_NAMES,
  type FieldName,
  TEMPLATE_FIELDS,
  TEMPLATE_NAMES,
  type TemplateFields,
  type TemplateName,
} from "./templates/fields.ts";
export type { LetterData } from "./templates/Letter.tsx";
export type { NoticeData } from "./templates/Notice.tsx";
export type { WeeklyData } from "./Weekly.tsx";

/** The text version keeps a heading as the string table wrote it, not in capitals. */
const KEEP_CASE = (["h1", "h2", "h3"] as const).map((selector) => ({
  selector,
  options: { uppercase: false },
}));

export interface Rendered {
  html: string;
  text: string;
}

async function both(email: ReactElement): Promise<Rendered> {
  const [html, text] = await Promise.all([
    render(email),
    render(email, { plainText: true, htmlToTextOptions: { selectors: KEEP_CASE } }),
  ]);
  return { html, text };
}

/** The "confirm subscription" email. Every piece of text it shows is in `data`. */
export function renderConfirm(data: ConfirmData): Promise<Rendered> {
  return both(createElement(Confirm, { data }));
}

/** The morning edition. Every piece of text it shows is in `data`. */
export function renderMorning(data: MorningData): Promise<Rendered> {
  return both(createElement(Morning, { data }));
}

/** The weekly edition. Every piece of text it shows is in `data`. */
export function renderWeekly(data: WeeklyData): Promise<Rendered> {
  return both(createElement(Weekly, { data }));
}

/**
 * A hand-written email from the desk (#156) in one of the four templates.
 * Every piece of text it shows is in `data`; the message's bold, links and
 * lists are parsed by `Body`, and nothing else in it takes effect.
 */
export type WrittenEmail =
  | { template: "notice"; data: NoticeData }
  | { template: "announcement"; data: NoticeData }
  | { template: "correction"; data: CorrectionData }
  | { template: "letter"; data: LetterData };

export function renderWritten(email: WrittenEmail): Promise<Rendered> {
  switch (email.template) {
    case "notice":
      return both(createElement(Notice, { data: email.data }));
    case "announcement":
      return both(createElement(Announcement, { data: email.data }));
    case "correction":
      return both(createElement(Correction, { data: email.data }));
    case "letter":
      return both(createElement(Letter, { data: email.data }));
  }
}
