/** @jsxImportSource preact */
/**
 * The not-found page's content (#138, board 21): a sentence as the page's
 * heading, a line on why there is nothing here, two ways out (the front page
 * and search) and a lifebuoy on the sea, beside the text on desktop and under
 * it on phones. The `EmptyState` README allows one button, so the first way
 * out is a button and the second a link, as `SearchNone` does (board 21 draws
 * two buttons). The page passes finished text and ready hrefs; no island.
 * Styles: `NotFound.css`.
 */
import type { VNode } from "preact";
import { Button } from "../../primitives/Button/Button.tsx";

export interface NotFoundProps {
  /** "This wave never formed." The page's `h1`. */
  title: string;
  /** Why there is nothing at this address. */
  text: string;
  /** The first way out, a button: the front page. */
  home: { href: string; text: string };
  /** The second, a link: search. */
  search: { href: string; text: string };
  /** The lifebuoy's accessible name. */
  lifebuoy: string;
}

/** A wave line across the drawing, `y` from the top, `amp` its height. */
const sea = (y: number, amp: number) =>
  `M-20,${y} ${Array.from({ length: 20 }, () => `q10,-${amp} 20,0`).join(" ")}`;

/**
 * Board 21's lifebuoy: a red and white ring tilted on two bands of sea, with
 * a gull above. Flat colour with `ink` outlines, drawn in the theme's
 * colours. It does not move (see SPEC.md).
 */
function Lifebuoy(props: { label: string }): VNode {
  return (
    <svg class="NotFound-art" viewBox="0 0 360 250" role="img" aria-label={props.label}>
      <path class="NotFound-ink" stroke-width="2.5" d="M262,40 q9,-10 18,0 q9,-10 18,0" />
      <path class="NotFound-sky" d={`${sea(170, 8)} V250 H-20 Z`} />
      <g transform="rotate(-12 180 118)">
        <circle class="NotFound-white" cx="180" cy="118" r="54" stroke-width="38" />
        <circle
          class="NotFound-red"
          cx="180"
          cy="118"
          r="54"
          stroke-width="38"
          stroke-dasharray="42.4 42.4"
          stroke-dashoffset="21.2"
        />
        <circle class="NotFound-ink" cx="180" cy="118" r="73" stroke-width="3" />
        <circle class="NotFound-ink" cx="180" cy="118" r="35" stroke-width="3" />
      </g>
      <path class="NotFound-blue" d={`${sea(196, 9)} V250 H-20 Z`} />
      <path class="NotFound-foam" stroke-width="2" d={sea(224, 6)} />
    </svg>
  );
}

export function NotFound(props: NotFoundProps): VNode {
  return (
    <section class="NotFound">
      <div class="NotFound-body">
        <h1 class="NotFound-title">{props.title}</h1>
        <p class="NotFound-text">{props.text}</p>
        <div class="NotFound-ways">
          <Button href={props.home.href}>{props.home.text}</Button>
          <a class="NotFound-link" href={props.search.href}>
            {props.search.text}
          </a>
        </div>
      </div>
      <Lifebuoy label={props.lifebuoy} />
    </section>
  );
}
