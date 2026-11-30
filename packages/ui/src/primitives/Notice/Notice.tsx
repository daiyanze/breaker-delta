/** @jsxImportSource preact */
/**
 * The notice (design system component Notice, boards 01 and 02, #122): a
 * small double-ruled box, as a newspaper prints a notice. Two forms:
 * - ebb: a ripple on top whose amplitude follows the wave's height, the
 *   topic's name, an obituary-style sentence and a bold line with the
 *   wave's height now;
 * - correction (board 03, #127): a red bold title with the time, what
 *   changed, and that the original stands beside it.
 * Styles: `Notice.css`.
 */
import type { VNode } from "preact";
import { RIPPLE } from "../../tokens/index.ts";

/**
 * One crest and one trough of the ripple, in drawing units, and the
 * drawing's height: boards 01 and 02 draw it on a 240 × 40 board.
 */
const PERIOD = 60;
const HEIGHT = 40;
/**
 * The viewBox is one period wide, so `meet` scales the drawing by the
 * box's height alone (wider than tall, every notice is): the amplitude
 * keeps its size however wide the notice is, and the line simply runs on.
 */
const VIEWBOX = `0 0 ${PERIOD} ${HEIGHT}`;
/** How far the line runs: wider than any notice at the content's width, plus the drift. */
const LENGTH = 40 * PERIOD;
/** The ripple's line sits in the middle of the board. */
const BASELINE = HEIGHT / 2;
/** The tallest amplitude whose crest and trough still fit on the board with the line's width. */
const MAX_AMPLITUDE = HEIGHT - 6;

/**
 * The ripple's amplitude for a wave of `height` (design system README,
 * "启事波纹振幅"): height ÷ 200 × 16, at least 2. Capped where the line
 * would leave the board, which no height the design draws reaches.
 */
export function rippleAmplitude(height: number): number {
  const amplitude = (height / RIPPLE.per) * RIPPLE.scale;
  return Math.min(MAX_AMPLITUDE, Math.max(RIPPLE.min, amplitude));
}

/**
 * The ripple's path: a line of quadratic curves from the left edge for
 * `LENGTH`, whole periods, so it can drift left by whole periods and start
 * again without a seam. A curve's control point is `amplitude` off the
 * line, so the line itself swings half of it each way (boards 01 and 02).
 */
export function ripplePath(amplitude: number): string {
  const half = PERIOD / 2;
  const a = Number(amplitude.toFixed(2));
  let d = `M0,${BASELINE}`;
  for (let x = 0; x < LENGTH; x += PERIOD) {
    d += ` q${half / 2},${-a} ${half},0 t${half},0`;
  }
  return d;
}

export interface NoticeProps {
  /** The topic's name, in its own language (`lang`, BCP 47). */
  title: { text: string; lang: string };
  /** The topic's page. */
  href: string;
  /** The obituary-style sentence, finished, in the page's language. */
  text: string;
  /** The bold last line: the height now and its 24-hour fall, finished. */
  now: string;
  /** The wave's height now, which sets the ripple's amplitude, and the ripple's accessible name. */
  ripple: { height: number; label: string };
  /**
   * The language of `text`, `now` and the ripple's name, when it is not the
   * page's: the catalog shows each language's state on every page. Pages
   * leave it out.
   */
  lang?: string;
}

/** A correction: its title with the time, what changed, and that the original is kept. */
export interface CorrectionNoticeProps {
  correction: { title: string; text: { text: string; lang: string }; kept: string };
  /** As `NoticeProps.lang`. */
  lang?: string;
}

export function Notice(props: NoticeProps | CorrectionNoticeProps): VNode {
  if ("correction" in props) {
    const { title, text, kept } = props.correction;
    return (
      <article class="Notice" data-kind="correction" lang={props.lang}>
        <h3 class="Notice-title">{title}</h3>
        <p class="Notice-change">
          <span lang={text.lang}>{text.text}</span>
          {/* A full-width stop brings its own space. */}
          {text.text.endsWith("。") ? "" : " "}
          {kept}
        </p>
      </article>
    );
  }
  return (
    <article class="Notice" lang={props.lang}>
      <svg
        class="Notice-ripple"
        viewBox={VIEWBOX}
        preserveAspectRatio="xMinYMid meet"
        role="img"
        aria-label={props.ripple.label}
      >
        <path class="Notice-ripple-line" d={ripplePath(rippleAmplitude(props.ripple.height))} />
      </svg>
      <h3 class="Notice-title">
        <a class="Notice-link" href={props.href} lang={props.title.lang}>
          {props.title.text}
        </a>
      </h3>
      <p class="Notice-text">{props.text}</p>
      <p class="Notice-now">{props.now}</p>
    </article>
  );
}
