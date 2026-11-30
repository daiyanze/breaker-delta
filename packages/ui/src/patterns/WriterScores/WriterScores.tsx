/** @jsxImportSource preact */
/**
 * "By summary writer" on the track record (#131, boards 06 to 08): one line
 * per summary writer, its name as stored, what it wrote and its own hit rate
 * as text, over a bar of the rate. The bar is hidden from screen readers:
 * the line above it says the same. Styles: `WriterScores.css`.
 */
import type { VNode } from "preact";
import { Band } from "../Band/Band.tsx";

export interface WriterScoresProps {
  /** Unique on the page: the band's id. */
  id: string;
  /** The section's name in the rail. */
  name: string;
  /** One sentence under the name. */
  note: string;
  writers: readonly {
    /** The writer's name, as stored. */
    name: string;
    /** What follows the name, from its separator on: ", 24 summaries, 73% held up". */
    detail: string;
    /** The rate in whole percent; left out while the writer has none, which draws no bar. */
    percent?: number;
  }[];
  /** The sentence in place of the writers when none is given. */
  empty: string;
}

export function WriterScores(props: WriterScoresProps): VNode {
  return (
    <Band id={props.id} name={props.name} note={props.note}>
      <div class="WriterScores">
        {props.writers.length === 0 ? (
          <p class="WriterScores-empty">{props.empty}</p>
        ) : (
          <ul class="WriterScores-list">
            {props.writers.map((w) => (
              <li key={w.name} class="WriterScores-row">
                <p class="WriterScores-text">
                  <strong>{w.name}</strong>
                  {w.detail}
                </p>
                {w.percent === undefined ? null : (
                  <svg
                    class="WriterScores-bar"
                    viewBox="0 0 100 1"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <rect class="WriterScores-track" width={100} height={1} />
                    <rect class="WriterScores-rate" width={w.percent} height={1} />
                  </svg>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Band>
  );
}
