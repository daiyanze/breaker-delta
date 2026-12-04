/** @jsxImportSource preact */
/**
 * One of the sources page's two groups (#136, boards 15 and 16): first-hand
 * ("Where stories start") or relaying ("Where they spread"), a `Band` with a
 * `SourceRow` per source group. Each bar is as long as its group's echoes
 * against the most any group in this list has (SourceRow README, "宽度按本组
 * 最大值等比"). Styles: `SourceList.css`.
 */
import type { VNode } from "preact";
import { Band } from "../Band/Band.tsx";
import { SourceRow, type SourceRowProps } from "../SourceRow/SourceRow.tsx";

/** A row as a page passes it: the echoes the bar is drawn from, in place of its length. */
export type SourceListRow = Omit<SourceRowProps, "share"> & { echoes: number };

export interface SourceListProps {
  /** Unique on the page: the band's id. */
  id: string;
  /** The section's name in the rail. */
  name: string;
  /** One sentence under the name. */
  note: string;
  /** In the order to show them. */
  rows: readonly SourceListRow[];
}

/** Each row's bar length in percent of the most echoes in the list; all 0 when none has any. */
export function shares(rows: readonly { echoes: number }[]): number[] {
  const most = Math.max(0, ...rows.map((r) => r.echoes));
  return rows.map((r) => (most === 0 ? 0 : (r.echoes / most) * 100));
}

export function SourceList(props: SourceListProps): VNode {
  const lengths = shares(props.rows);
  return (
    <Band id={props.id} name={props.name} note={props.note}>
      <ul class="SourceList">
        {props.rows.map(({ echoes: _, ...row }, i) => (
          <li key={row.href} class="SourceList-item">
            <SourceRow {...row} share={lengths[i] ?? 0} />
          </li>
        ))}
      </ul>
    </Band>
  );
}
