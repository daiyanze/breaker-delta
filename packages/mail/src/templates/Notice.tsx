/** @jsxImportSource react */
/**
 * Notice (#156, board 50): something went wrong or will be down. The tag "A
 * notice from the desk", the headline, the message and an optional button,
 * in the frame every email shares. Every piece of text comes in `data`.
 */
import type { ReactElement } from "react";
import { Block, Button, type Frame, type Link, Shell } from "../Shell.tsx";
import { font, INK, SPACE } from "../style.ts";
import { Body } from "./Body.tsx";

/** What a Notice or an Announcement shows. */
export interface NoticeData extends Frame {
  headline: string;
  /** Bold, links and lists only (`Body`). */
  message: string;
  /** The optional button; null without a label and a link. */
  button: Link | null;
}

/** The headline, the message and the button: the part a Notice and an Announcement share. */
export function Written({
  data,
  children,
}: {
  data: NoticeData;
  children?: ReactElement | null;
}): ReactElement {
  return (
    <Block last>
      <h1 style={{ margin: `0 0 ${SPACE.md}`, ...font("section"), color: INK }}>
        {data.headline}
      </h1>
      {children ?? null}
      <Body message={data.message} />
      {data.button ? <Button link={data.button} /> : null}
    </Block>
  );
}

export function Notice({ data }: { data: NoticeData }): ReactElement {
  return (
    <Shell frame={{ ...data, tagTone: "sun" }}>
      <Written data={data} />
    </Shell>
  );
}
