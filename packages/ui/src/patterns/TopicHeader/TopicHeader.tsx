/** @jsxImportSource preact */
/**
 * The top of the topic page (#125, boards 03 and 04): one breadcrumb line
 * with Copy link and Get the JSON on its right, the headline beside the
 * echo stack (#114) and the wave's height, and a strip of four cells, two
 * lines each. A topic later in its life (#151, board 44) has a line or two
 * under the breadcrumb (it went flat, another topic was merged into it), and
 * a flat one shows its peak, faded, in place of its height. A sentence under
 * the headline can say what the page measured (#647). Server-rendered; `CopyLink` in it is an island. Every string
 * is finished text in the page's language. Styles: `TopicHeader.css`.
 */
import type { VNode } from "preact";
import { Button } from "../../primitives/Button/Button.tsx";
import CopyLink, { type CopyLinkProps } from "../../primitives/CopyLink/CopyLink.island.tsx";
import { EchoStack } from "../EchoStack/EchoStack.tsx";

/**
 * The most dots a cell shows: nine of them (11px, 4px apart) are 131px
 * wide, the most that fit a cell of a 320px phone (140px, less its 8px
 * inner margin). With more sources the number alone says how many.
 */
export const MAX_DOTS = 9;

export interface TopicDots {
  /** Sources where the story started: solid dots. */
  origin: number;
  /** Sources that picked it up: rings. */
  pickup: number;
  /** What the dots show, read out in place of them. */
  label: string;
}

export interface TopicCell {
  /** The first line: "Number 1". */
  main: string;
  /** The second line: "of 16 on the front page". */
  note: string;
  /** The second line on phones, when `note` is too wide for one: "of 16". */
  short?: string;
  /** Dots before the second line; phones show them in its place (board 04). */
  dots?: TopicDots;
}

/**
 * A part of a line under the breadcrumb: finished text in the page's
 * language, or a text in its own language (another topic's name).
 */
export type TopicNoteRun = string | { text: string; lang: string };

export interface TopicHeaderProps {
  /** The id of the headline, which names the section. */
  id: string;
  /** The breadcrumb's name, read out: "Breadcrumb". */
  breadcrumb: string;
  /** The way back: the front page. */
  home: { href: string; label: string };
  /** This page in the breadcrumb, in the page's language; left out when it has no short name. */
  here?: string;
  copy: CopyLinkProps;
  json: { href: string; label: string };
  /** Saves the topic's tall share card (#129), on phones only; left out when there is no card. */
  save?: { href: string; file: string; label: string };
  /**
   * Lines under the breadcrumb (board 44), one each: that the wave went
   * flat, that another topic was merged into this one.
   */
  notes?: readonly (readonly TopicNoteRun[])[];
  /** The line above the headline of the tallest wave; other topics have none. */
  kicker?: string;
  /** The headline, in its own language. */
  title: { lang: string; text: string };
  /**
   * One sentence under the headline that says what the page measured, in
   * the page's language (#647): finished text built from code's figures,
   * which a reader, a search engine or an AI answer can quote on its own.
   * Left out, none.
   */
  lead?: string;
  /** The wave is going out, or flat: its headline is `ink-2` at weight 500. */
  fading: boolean;
  /** The wave's height, as `@bd/core` computed it; it sets the echo stack. */
  height: number;
  /**
   * A flat topic's peak height and its label ("at its peak"): the number
   * shows it in place of `height`, in `ink-2` at weight 500 (board 44).
   */
  peak?: { height: number; label: string };
  /** The echo stack's label, naming its number of sheets (`EchoStack`). */
  stackLabel: string;
  /** The change over 24 hours; left out when there is none to tell. */
  delta?: string;
  /** Rank, sources, echoes, since when. */
  cells: readonly [TopicCell, TopicCell, TopicCell, TopicCell];
}

function Dots(props: { dots: TopicDots }): VNode {
  const { origin, pickup, label } = props.dots;
  const dots = Array.from({ length: origin + pickup }, (_, k) => (
    <span key={k} class={k < origin ? "TopicHeader-dot" : "TopicHeader-dot TopicHeader-ring"} />
  ));
  return (
    <span class="TopicHeader-dots" role="img" aria-label={label}>
      {dots}
    </span>
  );
}

function Cell(props: { cell: TopicCell }): VNode {
  const { main, note, short, dots } = props.cell;
  const shown = dots !== undefined && dots.origin + dots.pickup <= MAX_DOTS ? dots : undefined;
  const phoneNote = shown === undefined && short === undefined;
  return (
    <li class="TopicHeader-cell">
      <strong class="TopicHeader-main">{main}</strong>
      <span class="TopicHeader-note">
        {shown === undefined ? null : <Dots dots={shown} />}
        <span class={phoneNote ? undefined : "TopicHeader-long"}>{note}</span>
        {short === undefined ? null : <span class="TopicHeader-short">{short}</span>}
      </span>
    </li>
  );
}

function Note(props: { runs: readonly TopicNoteRun[] }): VNode {
  return (
    <p class="TopicHeader-aside">
      {props.runs.map((run, k) =>
        typeof run === "string" ? (
          run
        ) : (
          <span key={k} lang={run.lang}>
            {run.text}
          </span>
        ),
      )}
    </p>
  );
}

export function TopicHeader(props: TopicHeaderProps): VNode {
  const { peak } = props;
  const number = peak === undefined ? props.height : peak.height;
  return (
    <section class="TopicHeader" aria-labelledby={props.id}>
      <div class="TopicHeader-top">
        <nav class="TopicHeader-crumbs" aria-label={props.breadcrumb}>
          <a class="TopicHeader-home" href={props.home.href}>
            {props.home.label}
          </a>
          {props.here === undefined ? null : (
            <>
              <span aria-hidden="true">/</span>
              <span class="TopicHeader-here" aria-current="page">
                {props.here}
              </span>
            </>
          )}
        </nav>
        <div class="TopicHeader-actions">
          <CopyLink {...props.copy} />
          <Button variant="secondary" href={props.json.href}>
            {props.json.label}
          </Button>
          {props.save === undefined ? null : (
            <span class="TopicHeader-save">
              <Button variant="secondary" href={props.save.href} download={props.save.file}>
                {props.save.label}
              </Button>
            </span>
          )}
        </div>
      </div>
      {(props.notes ?? []).map((runs, k) => (
        <Note key={k} runs={runs} />
      ))}
      <div class="TopicHeader-lead">
        <div class="TopicHeader-words">
          {props.kicker === undefined ? null : <p class="TopicHeader-kicker">{props.kicker}</p>}
          <h1
            id={props.id}
            class={props.fading ? "TopicHeader-title TopicHeader-fading" : "TopicHeader-title"}
            lang={props.title.lang}
          >
            {props.title.text}
          </h1>
          {props.lead === undefined ? null : <p class="TopicHeader-dek">{props.lead}</p>}
        </div>
        <div class="TopicHeader-figures">
          <EchoStack height={props.height} label={props.stackLabel} />
          <div class="TopicHeader-height">
            <data
              class={
                peak === undefined ? "TopicHeader-number" : "TopicHeader-number TopicHeader-fading"
              }
              value={number}
            >
              {Math.round(number)}
            </data>
            {peak === undefined ? null : <span class="TopicHeader-peak">{peak.label}</span>}
            {props.delta === undefined ? null : (
              <strong class="TopicHeader-delta">{props.delta}</strong>
            )}
          </div>
        </div>
      </div>
      <ul class="TopicHeader-strip">
        {props.cells.map((cell, k) => (
          <Cell key={k} cell={cell} />
        ))}
      </ul>
    </section>
  );
}
