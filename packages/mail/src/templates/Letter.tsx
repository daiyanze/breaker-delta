/** @jsxImportSource react */
/**
 * Letter (#156, board 50): words only, in the desk's own voice. No tag, no
 * headline, no button: the greeting, the message and the sign-off, in the
 * frame every email shares. Every piece of text comes in `data`.
 */
import type { ReactElement } from "react";
import { Block, type Frame, Shell } from "../Shell.tsx";
import { font, INK, SPACE } from "../style.ts";
import { Body } from "./Body.tsx";

export interface LetterData extends Omit<Frame, "tag" | "tagTone"> {
  greeting: string;
  /** Bold, links and lists only (`Body`). */
  message: string;
  signoff: string;
}

export function Letter({ data }: { data: LetterData }): ReactElement {
  const line = { margin: `0 0 ${SPACE.md}`, ...font("body"), color: INK };
  return (
    <Shell frame={data}>
      <Block last>
        {data.greeting ? <p style={line}>{data.greeting}</p> : null}
        <Body message={data.message} />
        {data.signoff ? <p style={{ ...line, margin: 0 }}>{data.signoff}</p> : null}
      </Block>
    </Shell>
  );
}
