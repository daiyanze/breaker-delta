/** @jsxImportSource preact */
/**
 * One row of the sources page (#136, `design/system/components/SourceRow`,
 * boards 15 and 16): the group's tile and name, a link to its own page, the
 * line under the name, its echoes over the last 14 days as a bar with the
 * number beside it, and its status as text. A status that is a problem is
 * `red` and says since when; the page writes that text. On phones the bar
 * goes under the name. The bar is hidden from screen readers: the number
 * beside it says the same. Styles: `SourceRow.css`.
 */
import type { VNode } from "preact";
import { SourceTile, type SourceTileProps } from "../SourceTile/SourceTile.tsx";

export interface SourceRowProps {
  /** The group's own page. */
  href: string;
  /** The group's name, as stored. */
  name: string;
  /** The line under the name: what the group reads ("Topic feeds"). */
  description: { text: string; lang: string };
  /** The tile: solid for a first-hand group, outlined for a relaying one. */
  tile: Pick<SourceTileProps, "fill" | "kind" | "label">;
  /** The number beside the bar, finished text: "456 echoes". */
  count: string;
  /** The bar's length in percent of the longest in its list, 0 to 100. */
  share: number;
  /** The status as finished text ("Healthy", "Failing since 11:00"); `problem` sets it in red. */
  status: { text: string; problem: boolean };
}

/** A share as a bar length: a whole percent from 0 to 100. */
export function barShare(share: number): number {
  return Math.min(100, Math.max(0, Math.round(share)));
}

export function SourceRow(props: SourceRowProps): VNode {
  return (
    <div class="SourceRow">
      <div class="SourceRow-source">
        <a class="SourceRow-link" href={props.href}>
          <SourceTile name={props.name} {...props.tile} />
        </a>
        <span class="SourceRow-description" lang={props.description.lang}>
          {props.description.text}
        </span>
      </div>
      <div class="SourceRow-count">
        <svg
          class="SourceRow-bar"
          viewBox="0 0 100 1"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <rect class="SourceRow-track" width={100} height={1} />
          <rect class="SourceRow-value" width={barShare(props.share)} height={1} />
        </svg>
        <span class="SourceRow-number">{props.count}</span>
      </div>
      <p class="SourceRow-status" data-problem={props.status.problem ? "" : undefined}>
        {props.status.text}
      </p>
    </div>
  );
}
