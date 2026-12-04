/** @jsxImportSource preact */
/**
 * The Changes page's list (#134, boards 11 and 12): one `Band` per run,
 * newest first, its time in the rail with how many changes it brought, and
 * its `ChangeRow`s under one another; then the link to earlier runs. With no
 * run it is one sentence. Styles: `ChangeRows.css`.
 */
import type { VNode } from "preact";
import { Button } from "../../primitives/Button/Button.tsx";
import { Band } from "../Band/Band.tsx";
import { ChangeRow, type ChangeRowProps } from "../ChangeRow/ChangeRow.tsx";

/** A row and what names it among the others (its change's id). */
export type ChangeRowsItem = ChangeRowProps & { id: string };

export interface ChangeRun {
  /** Unique on the page: the band's id. */
  id: string;
  /** The run's time, the band's name: "14:00". */
  name: string;
  /** Under it: "4 changes in this edition". */
  note: string;
  rows: readonly ChangeRowsItem[];
}

export interface ChangeRowsProps {
  /** Newest first. */
  runs: readonly ChangeRun[];
  /** The sentence in place of the runs when there is none. */
  empty: string;
  /** The link to the runs before the last one shown; left out when there are none. */
  earlier?: { href: string; text: string };
}

export function ChangeRows(props: ChangeRowsProps): VNode {
  const { runs, earlier } = props;
  return (
    <div class="ChangeRows">
      {runs.length === 0 ? <p class="ChangeRows-empty">{props.empty}</p> : null}
      {runs.map((run) => (
        <Band key={run.id} id={run.id} name={run.name} note={run.note}>
          <ol class="ChangeRows-list">
            {run.rows.map(({ id, ...row }) => (
              <li key={id} class="ChangeRows-item">
                <ChangeRow {...row} />
              </li>
            ))}
          </ol>
        </Band>
      ))}
      {earlier === undefined ? null : (
        <p class="ChangeRows-earlier">
          <Button href={earlier.href}>{earlier.text}</Button>
        </p>
      )}
    </div>
  );
}
