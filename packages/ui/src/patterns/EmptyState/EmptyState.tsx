/** @jsxImportSource preact */
/**
 * The empty state (#137, `design/system/components/EmptyState`, boards 17
 * to 19): one paragraph in the content area where a page has nothing to
 * show yet: an italic title that says what is missing, a sentence that says
 * when it will arrive, and at most one button for what can be done now. The
 * props hold one action at most, so a second button cannot be passed. The
 * README allows one drawing per case: the first run's is the calm sea at
 * sunrise of boards 17 and 18, under the paragraph across the content
 * width. The page passes finished text and a ready href. Styles:
 * `EmptyState.css`.
 */
import type { VNode } from "preact";
import { Button } from "../../primitives/Button/Button.tsx";

export interface EmptyStateProps {
  /** What is missing, as a short sentence: "No waves yet." An `h2`. */
  title: string;
  /** When it will arrive and why it is not here yet. */
  text: string;
  /** The one thing a reader can do now, a link; left out when there is nothing to do. */
  action?: { href: string; label: string };
  /**
   * The accessible name of the sunrise drawing (boards 17 and 18), for the
   * first run only; without it there is no drawing.
   */
  sunrise?: string;
}

/**
 * A calm sea at sunrise with a small sailboat (boards 17 and 18): flat
 * colour with `ink` outlines, the board's shapes and line widths. It does
 * not move: the board gives it no motion.
 */
function Sunrise(props: { label: string }): VNode {
  return (
    <svg class="EmptyState-sunrise" viewBox="0 0 1216 230" role="img" aria-label={props.label}>
      <path class="EmptyState-sun" stroke-width="3" d="M508,150 A100,100 0 0 1 708,150 Z" />
      <path
        class="EmptyState-ink"
        stroke-width="3"
        d="M608,20 V36 M486,62 L498,74 M730,62 L718,74 M0,150 H1216"
      />
      <path
        class="EmptyState-glint"
        stroke-width="3"
        d="M520,172 H696 M556,192 H660 M584,210 H632 M80,186 q14,-8 28,0 t28,0 t28,0 M1010,196 q14,-8 28,0 t28,0 t28,0 M300,206 q14,-8 28,0 t28,0"
      />
      <g transform="translate(930 146)">
        <path class="EmptyState-ink" stroke-width="3" d="M0,0 L0,-58" />
        <polygon class="EmptyState-red" points="5,-54 5,-8 40,-8" />
        <polygon class="EmptyState-jib" stroke-width="2.5" points="-5,-44 -5,-8 -28,-8" />
        <path class="EmptyState-hull" stroke-width="1.5" d="M-38,-2 L38,-2 L26,14 L-26,14 Z" />
      </g>
      <path
        class="EmptyState-ink"
        stroke-width="2.5"
        d="M210,70 q9,-10 18,0 q9,-10 18,0 M276,104 q7,-8 14,0 q7,-8 14,0"
      />
    </svg>
  );
}

export function EmptyState(props: EmptyStateProps): VNode {
  return (
    <section class="EmptyState">
      <div class="EmptyState-body">
        <h2 class="EmptyState-title">{props.title}</h2>
        <p class="EmptyState-text">{props.text}</p>
        {props.action === undefined ? null : (
          <Button href={props.action.href}>{props.action.label}</Button>
        )}
      </div>
      {props.sunrise === undefined ? null : <Sunrise label={props.sunrise} />}
    </section>
  );
}
