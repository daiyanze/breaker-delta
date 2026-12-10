/** @jsxImportSource preact */
/**
 * The landing page's card for a live beat (`design/landing/LandingEn.dc.html`,
 * the "Beats" section; ADR 0026, sections 3 and 4; #485): on the left the
 * "Live" mark, the beat's name, its line, its live figures and the button
 * into it with its host; on the right the tallest wave now and the next two
 * with their heights, and a link to the beat's whole front page. Delta the
 * cat naps on its top edge. The figures and the waves come from the beat's
 * board; without one (the beat's API did not answer) both are left out and
 * the rest of the card stands. Server-rendered, not an island. Styles:
 * `BeatCard.css`.
 */
import type { VNode } from "preact";
import { Button } from "../../primitives/Button/Button.tsx";
import { Mascot } from "../Mascot/Mascot.tsx";

export interface BeatCardFigure {
  /** The number, formatted for the page's language. */
  value: string;
  label: string;
  /** A wave height, drawn in `red` as the design system's wave numbers are. */
  accent?: boolean;
}

export interface BeatCardWave {
  headline: string;
  /** The headline's language when it is not the page's (a source's own headline). */
  lang?: string;
  /** The wave's height, formatted; the tallest wave's is among the figures, so it has none. */
  height?: string;
}

export interface BeatCardBoard {
  /** The line above the tallest wave ("Tallest wave right now"). */
  kicker: string;
  /** The tallest wave, then the next two at most, tallest first. At least one. */
  waves: readonly BeatCardWave[];
  /** The link to the beat's whole front page. */
  front: { href: string; label: string };
}

export interface BeatCardProps {
  name: string;
  /** One line on what the beat watches. */
  line: string;
  /** The mark above the name ("Live"). */
  live: string;
  /** The beat's address, where the button goes. */
  href: string;
  /** The button's label ("Open the beat"). */
  open: string;
  /** The beat's host, shown beside the button (`ai-tech.breakerdelta.com`). */
  host: string;
  /** The live figures, in the board's order; absent or empty, none are shown. */
  figures?: readonly BeatCardFigure[];
  /** The beat's waves now; absent, the right column is left out. */
  board?: BeatCardBoard;
  /** What Delta is, read out in its place ("Delta the cat, napping"). */
  catLabel: string;
}

export function BeatCard(props: BeatCardProps): VNode {
  const figures = props.figures ?? [];
  const board = props.board !== undefined && props.board.waves.length > 0 ? props.board : null;
  const [lead, ...rest] = board?.waves ?? [];
  return (
    <div class="BeatCard">
      <div class="BeatCard-cat">
        <Mascot mascot="delta" pose="napping" label={props.catLabel} />
      </div>
      <div class="BeatCard-frame">
        <div class="BeatCard-info">
          <span class="BeatCard-live">{props.live}</span>
          <h3 class="BeatCard-name">{props.name}</h3>
          <p class="BeatCard-line">{props.line}</p>
          {figures.length === 0 ? null : (
            <dl class="BeatCard-figures">
              {figures.map((f) => (
                <div
                  key={f.label}
                  class="BeatCard-figure"
                  data-accent={f.accent === true ? "" : undefined}
                >
                  <dt class="BeatCard-label">{f.label}</dt>
                  <dd class="BeatCard-value">{f.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <div class="BeatCard-actions">
            <Button href={props.href} variant="solid">
              {props.open}
            </Button>
            <span class="BeatCard-host">{props.host}</span>
          </div>
        </div>
        {board === null || lead === undefined ? null : (
          <div class="BeatCard-board">
            <p class="BeatCard-kicker">{board.kicker}</p>
            <ol class="BeatCard-waves">
              <li class="BeatCard-lead" lang={lead.lang}>
                {lead.headline}
              </li>
              {rest.map((w, i) => (
                <li key={i} class="BeatCard-wave">
                  <span class="BeatCard-headline" lang={w.lang}>
                    {w.headline}
                  </span>
                  {w.height === undefined ? null : <span class="BeatCard-height">{w.height}</span>}
                </li>
              ))}
            </ol>
            <a class="BeatCard-front" href={board.front.href}>
              {board.front.label}
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
