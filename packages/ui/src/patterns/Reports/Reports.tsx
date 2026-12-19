/** @jsxImportSource preact */
/**
 * The front page's reports block (owner, 2026-12-19, design "B2"): the
 * daily, the weekly and the monthly report as three tiles, each with its
 * period, its tallest wave and the next ones. Spec: `SPEC.md`; styles:
 * `Reports.css`.
 */
import type { VNode } from "preact";

export interface ReportLine {
  /** The wave's title, with its own language. */
  title: { text: string; lang: string };
  /** Its peak in the period. */
  height: number;
  /** Formed in the period: the number is red. */
  isNew: boolean;
}

export interface ReportTile {
  /** "daily", "weekly" or "monthly": the list's key and the tile's mark. */
  kind: string;
  /** The report's name: "Daily". */
  name: string;
  /** Its period, finished: "Dec 19", "Dec 14 to 20", "December 2026". */
  period: string;
  /** The report's page. */
  href: string;
  /** The link's text: "Read today's report". */
  action: string;
  /** One line of figures: "27 waves, 9 new". */
  figures: string;
  /** Its waves, tallest first: the first is the tile's headline. */
  waves: ReportLine[];
}

export interface ReportsProps {
  /** The block's heading, e.g. "Daily, weekly, monthly". */
  title: string;
  /** One line beside the heading. */
  note: string;
  tiles: ReportTile[];
}

/** Waves a tile lists under its headline. */
export const REPORT_LINES = 3;

const number = (line: ReportLine, cls: string): VNode => (
  <span class={cls} {...(line.isNew ? { "data-new": "true" } : {})}>
    {line.height}
  </span>
);

export function Reports(props: ReportsProps): VNode {
  return (
    <section class="Reports" aria-label={props.title}>
      <div class="Reports-head">
        <h2 class="Reports-title">{props.title}</h2>
        <p class="Reports-note">{props.note}</p>
      </div>
      <ul class="Reports-grid">
        {props.tiles.map((tile) => {
          const [lead, ...rest] = tile.waves;
          return (
            <li class="Reports-tile" data-kind={tile.kind} key={tile.kind}>
              <p class="Reports-kind">
                <strong class="Reports-name">{tile.name}</strong>
                <span class="Reports-period">{tile.period}</span>
              </p>
              {lead === undefined ? null : (
                <h3 class="Reports-lead">
                  <span class="Reports-lead-title" lang={lead.title.lang}>
                    {lead.title.text}
                  </span>
                  {number(lead, "Reports-number")}
                </h3>
              )}
              {rest.length === 0 ? null : (
                <ol class="Reports-lines">
                  {rest.slice(0, REPORT_LINES).map((line) => (
                    <li class="Reports-line" key={line.title.text}>
                      <span class="Reports-line-title" lang={line.title.lang}>
                        {line.title.text}
                      </span>
                      {number(line, "Reports-line-number")}
                    </li>
                  ))}
                </ol>
              )}
              <p class="Reports-figures">{tile.figures}</p>
              <a class="Reports-link" href={tile.href}>
                {tile.action}
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
