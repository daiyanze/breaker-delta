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
import { Weekly, type WeeklyData } from "./Weekly.tsx";

export type { ConfirmData, ConfirmStrings } from "./Confirm.tsx";
export type { MorningData, WaveLine } from "./Morning.tsx";
export type { Frame, Link } from "./Shell.tsx";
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
