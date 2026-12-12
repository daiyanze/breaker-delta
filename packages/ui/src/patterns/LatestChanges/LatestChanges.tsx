/** @jsxImportSource preact */
/**
 * "Just changed" (front page redesign, 2026-12;
 * `design/system/components/LatestChanges`): the latest few changes in the
 * front band's right rail, under the newspaper box, one `ChangeRow` each,
 * newest first, and a link to the Changes page. Styles:
 * `LatestChanges.css`.
 */
import type { VNode } from "preact";
import { ChangeRow, type ChangeRowProps } from "../ChangeRow/ChangeRow.tsx";

export interface LatestChangesProps {
  /** Unique on the page: the heading is `<id>-name`. */
  id: string;
  /** The heading, "Just changed". */
  name: string;
  /** The latest changes, newest first; the page gives at most a handful. */
  rows: readonly ChangeRowProps[];
  /** The link to the Changes page, "See every change". */
  all: { href: string; text: string };
}

export function LatestChanges(props: LatestChangesProps): VNode {
  const nameId = `${props.id}-name`;
  return (
    <section class="LatestChanges" aria-labelledby={nameId}>
      <h2 id={nameId} class="LatestChanges-name">
        {props.name}
      </h2>
      <ol class="LatestChanges-list">
        {props.rows.map((row) => (
          <li key={`${row.kind}-${row.title.href}-${row.time.at}`} class="LatestChanges-item">
            <ChangeRow {...row} />
          </li>
        ))}
      </ol>
      <a class="LatestChanges-all" href={props.all.href}>
        {props.all.text}
      </a>
    </section>
  );
}
