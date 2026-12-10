/** @jsxImportSource preact */
/**
 * The track record's header (#130, boards 06 to 08): the page's heading and
 * what it means on the left, the overall score on the right. With a rate
 * the score is one large number, what it is a share of, and a note; without
 * one, a short sentence in its place and a note, so "nothing checked yet"
 * is never drawn as 0%. Styles: `RecordHero.css`.
 */
import type { VNode } from "preact";

export interface RecordHeroProps {
  /** The page's heading (its `h1`). */
  title: string;
  /** What the page is about, under the heading. */
  note: string;
  /** The score as text ("71%") and what it is a share of; left out while there is no rate. */
  score?: { value: string; label: string };
  /** The sentence in the score's place while there is no rate ("No verdicts yet."). */
  none: string;
  /** The small print under the score or the sentence. */
  detail: string;
}

export function RecordHero(props: RecordHeroProps): VNode {
  const { score } = props;
  return (
    <div class="RecordHero">
      <div class="RecordHero-lead">
        <h1 class="RecordHero-title">{props.title}</h1>
        <p class="RecordHero-note">{props.note}</p>
      </div>
      <div class="RecordHero-side">
        {score === undefined ? (
          <p class="RecordHero-none">{props.none}</p>
        ) : (
          <p class="RecordHero-score">
            <span class="RecordHero-value">{score.value}</span>{" "}
            <span class="RecordHero-label">{score.label}</span>
          </p>
        )}
        <p class="RecordHero-detail">{props.detail}</p>
      </div>
    </div>
  );
}
