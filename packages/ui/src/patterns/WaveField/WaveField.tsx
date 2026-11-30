/** @jsxImportSource preact */
/**
 * "Every wave so far" on the track record (#130, boards 06 to 08): a name
 * and a line on the left, every registered wave's `VerdictMark` as a field
 * on the right, with the legend under it. With no wave registered, one
 * sentence in the field's place. Styles: `WaveField.css`.
 */
import type { VNode } from "preact";
import { VerdictMarks, type VerdictMarksProps } from "../VerdictMarks/VerdictMarks.tsx";

export interface WaveFieldProps {
  /** Unique on the page; the heading's element id is `field-<id>`. */
  id: string;
  /** The section's name. */
  name: string;
  /** How many there are and how to read them; left out with none. */
  note?: string;
  /** The marks, their accessible name and the legend. */
  field: VerdictMarksProps;
  /** The sentence in the field's place when there is no mark. */
  empty: string;
}

export function WaveField(props: WaveFieldProps): VNode {
  const headingId = `field-${props.id}`;
  return (
    <section class="WaveField" aria-labelledby={headingId}>
      <div class="WaveField-text">
        <h2 id={headingId} class="WaveField-name">
          {props.name}
        </h2>
        {props.note === undefined ? null : <p class="WaveField-note">{props.note}</p>}
      </div>
      <div class="WaveField-marks">
        {props.field.marks.length === 0 ? (
          <p class="WaveField-empty">{props.empty}</p>
        ) : (
          <VerdictMarks {...props.field} />
        )}
      </div>
    </section>
  );
}
