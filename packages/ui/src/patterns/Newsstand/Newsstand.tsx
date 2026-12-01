/** @jsxImportSource preact */
/**
 * The newsstand (#116, boards 01 and 02, `design/system/components/Newsstand`):
 * the first thing on the front page, to switch between the latest editions.
 * A sign with the title of the edition the page shows, a striped awning, a
 * row of small papers (`EditionPaper`), the next edition (`NextEdition`) and
 * a counter. One paper is one run, whatever the run interval.
 *
 * The papers are newest first in the markup, as on the boards, and the row
 * runs from right to left, so the newest stands on the right. How many show
 * is the row's width (`styles/papers.ts`): the oldest hide first, and none
 * lies on another. The Earlier pile (#117) and the cat (#118) come later:
 * the papers stand at the row's right end and shrink in number, never in
 * size, so the pile takes the left end; the roof keeps the cat's height.
 *
 * Every paper is a link, so it works without JavaScript; the countdown is the
 * one island. Styles: `Newsstand.css`.
 */
import type { VNode } from "preact";
import { EditionPaper, type EditionPaperProps } from "../EditionPaper/EditionPaper.tsx";
import NextEdition, { type NextEditionProps } from "../NextEdition/NextEdition.island.tsx";

export interface NewsstandProps {
  /** The section's name, "Newsstand"; read out, not shown. */
  name: string;
  /** The sign: the title of the edition the page shows, "The 14:00 edition". */
  title: string;
  /** Only when that edition is not the latest: the way back, long, and short for phones. */
  back?: { href: string; label: string; short: string };
  /** What the row of papers is, "The latest editions". */
  papersLabel: string;
  /** Newest first. */
  papers: readonly EditionPaperProps[];
  next: NextEditionProps;
}

/** A stripe's width and the awning's height in its drawing (board 01). */
const STRIPE = 24;
const AWNING = 44;
/** Stripes across the awning, on desktop and on phones (boards 01 and 02). */
const DESKTOP_STRIPES = 26;
const PHONE_STRIPES = 8;

/** The awning as one drawing: striped, each stripe ending in a scallop, stretched to the width. */
function Awning({ stripes, kind }: { stripes: number; kind: string }): VNode {
  return (
    <svg
      class={`Newsstand-awning Newsstand-awning-${kind}`}
      viewBox={`0 0 ${stripes * STRIPE} ${AWNING}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {Array.from({ length: stripes }, (_, i) => (
        <path
          key={i}
          class={i % 2 === 0 ? "Newsstand-stripe Newsstand-stripe-red" : "Newsstand-stripe"}
          d={`M${i * STRIPE},1 h${STRIPE} V30 a12,12 0 0 1 -${STRIPE},0 Z`}
        />
      ))}
      <path class="Newsstand-edge" d={`M0,1 H${stripes * STRIPE}`} />
    </svg>
  );
}

export function Newsstand(props: NewsstandProps): VNode {
  const { back } = props;
  return (
    <section class="Newsstand" aria-label={props.name}>
      <div class="Newsstand-roof">
        <h2 class="Newsstand-sign">{props.title}</h2>
        {back === undefined ? null : (
          <a class="Newsstand-back" href={back.href}>
            <span class="Newsstand-long">{back.label}</span>
            <span class="Newsstand-short" aria-hidden="true">
              {back.short}
            </span>
          </a>
        )}
      </div>
      <Awning stripes={DESKTOP_STRIPES} kind="desktop" />
      <Awning stripes={PHONE_STRIPES} kind="phone" />
      <div class="Newsstand-stand">
        <ol class="Newsstand-papers" aria-label={props.papersLabel}>
          {props.papers.map((paper) => (
            <li key={paper.href} class="Newsstand-paper">
              <EditionPaper {...paper} />
            </li>
          ))}
        </ol>
        <NextEdition {...props.next} />
      </div>
      <div class="Newsstand-counter" aria-hidden="true" />
    </section>
  );
}
