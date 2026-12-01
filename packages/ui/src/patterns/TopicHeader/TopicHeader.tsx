/** @jsxImportSource preact */
/**
 * The top of the topic page (#125, boards 03 and 04): one breadcrumb line
 * with Copy link and Get the JSON on its right, the headline beside the
 * echo stack (#114) and the wave's height, and a strip of four cells, two
 * lines each. Server-rendered; `CopyLink` in it is an island. Every string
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
  /** The line above the headline of the tallest wave; other topics have none. */
  kicker?: string;
  /** The headline, in its own language. */
  title: { lang: string; text: string };
  /** The wave is going out, or flat: its headline is `ink-2` at weight 500. */
  fading: boolean;
  /** The wave's height, as `@bd/core` computed it. */
  height: number;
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

export function TopicHeader(props: TopicHeaderProps): VNode {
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
        </div>
        <div class="TopicHeader-figures">
          <EchoStack height={props.height} label={props.stackLabel} />
          <div class="TopicHeader-height">
            <data class="TopicHeader-number" value={props.height}>
              {Math.round(props.height)}
            </data>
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
