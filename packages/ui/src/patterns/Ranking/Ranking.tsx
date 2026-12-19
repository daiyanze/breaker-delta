/** @jsxImportSource preact */
/**
 * The front page's ranking block (owner, 2026-12-19, design "B2"): the
 * tallest waves as rows, each on a bar as long as its height against the
 * tallest. Spec: `SPEC.md`; styles: `Ranking.css`.
 */
import type { VNode } from "preact";

export interface RankingRow {
  href: string;
  /** The wave's title, with its own language. */
  title: { text: string; lang: string };
  height: number;
  /** Formed today: the number is red. */
  isNew: boolean;
  /** The bar's length, a whole percent of the row (0 to 100). */
  share: number;
}

export interface RankingProps {
  /** The block's heading, e.g. "Wave ranking". */
  title: string;
  /** One line beside the heading: what the order is. */
  note: string;
  /** The rows, tallest first; the list numbers them. */
  rows: RankingRow[];
  /** Links at the heading's end, in order: a report's earlier and later periods. */
  links?: readonly { href: string; text: string }[];
  /** The link to the whole ranking, after them. */
  all?: { href: string; text: string };
}

/** The bar is a picture's attribute, not a style: 100 units wide, drawn to the row's width. */
const BAR_UNITS = 100;

export function Ranking(props: RankingProps): VNode {
  return (
    <section class="Ranking" aria-label={props.title}>
      <div class="Ranking-head">
        <h2 class="Ranking-title">{props.title}</h2>
        <p class="Ranking-note">{props.note}</p>
        {[...(props.links ?? []), ...(props.all === undefined ? [] : [props.all])].map((link) => (
          <a class="Ranking-all" href={link.href} key={link.href}>
            {link.text}
          </a>
        ))}
      </div>
      <ol class="Ranking-list">
        {props.rows.map((row, i) => (
          <li key={row.href}>
            <a class="Ranking-row" href={row.href}>
              <span class="Ranking-rank" aria-hidden="true">
                {i + 1}
              </span>
              <span class="Ranking-wave">
                <svg
                  class="Ranking-bar"
                  viewBox={`0 0 ${BAR_UNITS} 1`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  focusable="false"
                >
                  <rect
                    width={Math.max(0, Math.min(BAR_UNITS, Math.round(row.share)))}
                    height="1"
                  />
                </svg>
                <span class="Ranking-name" lang={row.title.lang}>
                  {row.title.text}
                </span>
              </span>
              <span class="Ranking-number" {...(row.isNew ? { "data-new": "true" } : {})}>
                {row.height}
              </span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
