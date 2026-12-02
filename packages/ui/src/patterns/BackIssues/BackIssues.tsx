/** @jsxImportSource preact */
/**
 * Back issues (#117, boards 01 and 02, `design/system/components/Newsstand`):
 * the Earlier pile at the newsstand's left end, and the drawer it opens
 * under the counter: a row of days, and one place per run of the day shown.
 * A run that printed is an `EditionPaper`, drawn as on the stand; one still
 * to come is a dashed paper; one that did not finish is an empty place.
 *
 * A `<details>`, so it opens, and its papers and days are followed, without
 * JavaScript. A day is a URL of its own, the page with that day's drawer
 * open; the page fetches nothing. The stylesheet animates both directions
 * (`BackIssues.css`). The Close button, with Escape and where the focus
 * goes, is the one island (`BackIssues.island.tsx`).
 */
import type { VNode } from "preact";
import { type FilterItem, Filters } from "../../primitives/Filters/Filters.tsx";
import { EditionPaper, type EditionPaperProps } from "../EditionPaper/EditionPaper.tsx";
import Close from "./BackIssues.island.tsx";

/** Where the drawer's links land: its panel's id. */
export const BACK_ISSUES_ID = "back-issues";

/** One run's place in the drawer. */
export type BackIssue =
  | ({ kind: "printed" } & EditionPaperProps)
  /** Still to come, `text` says so ("not yet"); or missed, `text` is read out. */
  | { kind: "later" | "missed"; time: string; text: string };

export interface BackIssuesProps {
  /**
   * The pile: "Earlier", and under it what it holds, "7 days"; `current`
   * when the edition the page shows is in it, not on the stand.
   */
  pile: { name: string; note: string; current?: boolean };
  /** The drawer's heading, "Back issues". */
  name: string;
  /** The row of days: its name, and each day as a link. */
  days: { label: string; items: readonly FilterItem[] };
  /** What the list is, "The editions of Nov 19". */
  listLabel: string;
  /** The runs of the day, in order. */
  issues: readonly BackIssue[];
  /** The line under them, what a place is. */
  note: string;
  /** The button that closes the drawer, "Close". */
  close: string;
  /** Starts open: a page whose URL names a day. */
  open?: boolean;
}

function Place({ issue }: { issue: BackIssue }): VNode {
  if (issue.kind === "printed") {
    const { kind: _, ...paper } = issue;
    return <EditionPaper {...paper} />;
  }
  return (
    <span class={`BackIssues-${issue.kind}`}>
      <span class="BackIssues-time">{issue.time}</span>{" "}
      <span class="BackIssues-text">{issue.text}</span>
    </span>
  );
}

export function BackIssues(props: BackIssuesProps): VNode {
  const { pile } = props;
  return (
    <details class="BackIssues" open={props.open === true}>
      <summary class="BackIssues-pile" aria-current={pile.current === true ? "true" : undefined}>
        <span class="BackIssues-sheet" />
        <span class="BackIssues-sheet" />
        <span class="BackIssues-sheet">
          <span class="BackIssues-earlier">{pile.name}</span>{" "}
          <span class="BackIssues-held">{pile.note}</span>
        </span>
      </summary>
      <div class="BackIssues-drawer">
        <div class="BackIssues-panel" id={BACK_ISSUES_ID}>
          <div class="BackIssues-head">
            <h3 class="BackIssues-name">{props.name}</h3>
            <Filters label={props.days.label} items={props.days.items} />
            <Close label={props.close} />
          </div>
          <ol class="BackIssues-list" aria-label={props.listLabel}>
            {props.issues.map((issue, i) => (
              <li key={i} class="BackIssues-place">
                <Place issue={issue} />
              </li>
            ))}
          </ol>
          <p class="BackIssues-note">{props.note}</p>
        </div>
      </div>
    </details>
  );
}
