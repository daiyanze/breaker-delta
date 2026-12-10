/** @jsxImportSource react */
/**
 * Correction (#156, board 50): an email or a page of ours was wrong. The red
 * tag "Correction", the headline, what we wrote (struck through), what it
 * should say (in bold), the message and an optional button. Every piece of
 * text, the two labels included, comes in `data`.
 */
import type { ReactElement } from "react";
import { Shell } from "../Shell.tsx";
import { font, INK, INK_2, SPACE } from "../style.ts";
import { type NoticeData, Written } from "./Notice.tsx";

export interface CorrectionData extends NoticeData {
  /** "We wrote" and what was wrong. */
  wroteLabel: string;
  wrote: string;
  /** "It should say" and what is right. */
  shouldLabel: string;
  should: string;
}

export function Correction({ data }: { data: CorrectionData }): ReactElement {
  const label = { margin: `0 0 ${SPACE.xs}`, ...font("kicker"), color: INK_2 };
  const line = { margin: `0 0 ${SPACE.md}`, ...font("body"), color: INK };
  return (
    <Shell frame={{ ...data, tagTone: "red" }}>
      <Written data={data}>
        <div>
          <p style={label}>{data.wroteLabel}</p>
          <p style={line}>
            <s style={{ textDecoration: "line-through", color: INK_2 }}>{data.wrote}</s>
          </p>
          <p style={label}>{data.shouldLabel}</p>
          <p style={line}>
            <strong style={{ fontWeight: 700 }}>{data.should}</strong>
          </p>
        </div>
      </Written>
    </Shell>
  );
}
