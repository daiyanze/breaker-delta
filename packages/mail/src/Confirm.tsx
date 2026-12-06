/** @jsxImportSource react */
/**
 * The "confirm subscription" email (#273, #143, board 29; ADR 0020, section
 * 7): one sentence as the heading, what the reader asked for, one button, a
 * note on the link's life, in the shared frame. Every piece of text comes in
 * `data`; the template writes none of its own.
 */
import type { ReactElement } from "react";
import { Block, Button, type Frame, Shell } from "./Shell.tsx";
import { font, INK, INK_2, SPACE } from "./style.ts";

/** The confirm email's own text, one entry per language in the pipeline's string table. */
export interface ConfirmStrings {
  /** The subject line, also the document's title. */
  subject: string;
  /** The line an inbox shows beside the subject; not in the text version. */
  preview: string;
  /** "One click and the morning edition is yours." */
  title: string;
  /** What the reader asked for and what comes next. */
  text: string;
  /** The button's label: "Confirm my subscription". */
  button: string;
  /** The link's life, and what to do if the reader did not ask. */
  note: string;
  /** The footer's line: why this site writes. */
  footer: string;
}

export interface ConfirmData extends ConfirmStrings, Pick<Frame, "lang" | "siteName" | "top"> {
  /** The confirmation link. */
  href: string;
  /** The site's address, linked in the footer. */
  siteHref: string;
  /** How the footer writes the address: "breakerdelta.com". */
  siteLabel: string;
  /** The unsubscribe link's label. */
  unsubscribe: string;
  unsubscribeHref: string;
}

export function Confirm({ data }: { data: ConfirmData }): ReactElement {
  return (
    <Shell
      frame={{
        ...data,
        links: [
          { label: data.siteLabel, href: data.siteHref },
          { label: data.unsubscribe, href: data.unsubscribeHref },
        ],
      }}
    >
      <Block last>
        <h1 style={{ margin: `0 0 ${SPACE.md}`, ...font("section"), color: INK }}>{data.title}</h1>
        <p style={{ margin: `0 0 ${SPACE.lg}`, ...font("body") }}>{data.text}</p>
        <Button link={{ label: data.button, href: data.href }} />
        <p style={{ margin: `${SPACE.lg} 0 0`, ...font("small"), color: INK_2 }}>{data.note}</p>
      </Block>
    </Shell>
  );
}
