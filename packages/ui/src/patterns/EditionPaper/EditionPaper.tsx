/** @jsxImportSource preact */
/**
 * A small paper: one run as the newsstand shows it (#116, boards 01 and 02,
 * `design/system/components/EditionPaper`), a link that opens the front page
 * of that run. Its three bars are that run's three tallest waves, each as
 * long as the wave's height ÷ 2 in percent of the paper. The selected paper
 * has `aria-current`. Styles: `EditionPaper.css`.
 */
import type { VNode } from "preact";

export interface EditionPaperProps {
  /** The front page of this run. */
  href: string;
  /** What the link does, "Open the 14:00 edition, 16 up". */
  label: string;
  /** The run's local time, "14:00". */
  time: string;
  /** The run's tallest waves, tallest first; the first three are drawn. */
  heights: readonly number[];
  /** The tallest wave formed on the run's day: its bar is red. */
  formed: boolean;
  /** How many waves were up, "16 up". */
  up: string;
  /** The edition the page shows. */
  current?: boolean;
}

/** The bars on a paper. */
const BARS = 3;

/** A bar's length in percent: the wave's height ÷ 2, never past the paper. */
export function barLength(height: number): number {
  return Math.min(100, Math.max(0, Math.round(height * 50) / 100));
}

export function EditionPaper(props: EditionPaperProps): VNode {
  return (
    <a
      class="EditionPaper"
      href={props.href}
      aria-label={props.label}
      aria-current={props.current === true ? "true" : undefined}
    >
      <span class="EditionPaper-sheet">
        <span class="EditionPaper-time">{props.time}</span>
        {props.heights.slice(0, BARS).map((height, i) => (
          <svg
            // biome-ignore lint/suspicious/noArrayIndexKey: a bar is its place in the top three
            key={i}
            class="EditionPaper-bar"
            data-bar={i + 1}
            data-formed={i === 0 && props.formed ? "" : undefined}
            aria-hidden="true"
          >
            <rect width={`${barLength(height)}%`} height="100%" />
          </svg>
        ))}
        <span class="EditionPaper-up">{props.up}</span>
      </span>
    </a>
  );
}
