/** @jsxImportSource preact */
/**
 * One row of the Changes page (#134, `design/system/components/ChangeRow`,
 * boards 11 and 12): the kind's tag, the topic's title as the link to its
 * page with one line of detail under it, and the time it happened. Seven
 * kinds, one per change type the pipeline records (ADR 0014), each tag told
 * apart by its fill and its frame (solid, double, dashed) as well as its
 * colour. Styles: `ChangeRow.css`.
 */
import type { ChangeType } from "@bd/contracts";
import type { VNode } from "preact";

/**
 * Every kind, in the order the ChangeRow README lists them;
 * `ChangeRow.test.tsx` checks it against `ChangeTypeSchema`.
 */
export const CHANGE_KINDS: readonly ChangeType[] = [
  "wave_formed",
  "wave_rising",
  "summary_updated",
  "corrected",
  "withdrawn",
  "verdict",
  "went_flat",
];

export interface ChangeRowProps {
  kind: ChangeType;
  /** The tag's text in the page's language: "New wave", "Went flat". */
  tag: string;
  /** The topic's title, in its own language, and its page. */
  title: { text: string; lang: string; href: string };
  /** One line of what happened, in its own language. */
  detail?: { text: string; lang: string };
  /** When it happened: the clock time shown ("14:02") and the instant. */
  time: { text: string; at: string };
}

export function ChangeRow(props: ChangeRowProps): VNode {
  const { title, detail, time } = props;
  return (
    <div class="ChangeRow" data-kind={props.kind}>
      <span class="ChangeRow-kind">
        <span class="ChangeRow-tag">{props.tag}</span>
      </span>
      <span class="ChangeRow-body">
        <span class="ChangeRow-main">
          <a class="ChangeRow-title" href={title.href} lang={title.lang}>
            {title.text}
          </a>
          {detail === undefined ? null : (
            <span class="ChangeRow-detail" lang={detail.lang}>
              {detail.text}
            </span>
          )}
        </span>
        <time class="ChangeRow-time" dateTime={time.at}>
          {time.text}
        </time>
      </span>
    </div>
  );
}
