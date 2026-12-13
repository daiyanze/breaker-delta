/** @jsxImportSource preact */
/**
 * The tide table (#121, boards 01 and 02): a picture of the day, when waves
 * formed, hour by hour. A 24-hour chart whose sea surface swells at each
 * wave's formation hour (`surface.ts`), a red dot per wave with its height
 * (waves formed within half an hour share one dot, labelled with the highest
 * height and how many more, "71 +3"),
 * high water marked, and under it a list of the same waves as links, which
 * is what a screen reader reads: the chart is one image with a summary.
 *
 * Each dot's group and each list item carry `data-mark`, the dot's number,
 * so `TideTip.island.tsx` can show which waves a dot stands for (pointer
 * and focus only; without it nothing is missing).
 *
 * Two SVGs, one inside the other. The inner one holds the sea in hours
 * across and pixels down, stretched to the width (`preserveAspectRatio`
 * none, strokes that do not scale); the outer one holds everything with
 * text or a round shape, placed by a share of the width and drawn in
 * pixels, so the type keeps its size and the page never scrolls sideways.
 * Styles: `TideTable.css`.
 */
import type { VNode } from "preact";
import {
  across,
  areaPath,
  clock,
  HEIGHT,
  HOURS,
  highWater,
  labelOffsets,
  marks,
  PER_HOUR,
  seaY,
  surfacePath,
  WATERLINE,
} from "./surface.ts";
import TideTip from "./TideTip.island.tsx";

/** One wave formed today, as the page has resolved it. */
export interface TideWave {
  /** The wave's topic page. */
  href: string;
  /** The hour of the day it formed, 0 to 24, in the site's time zone. */
  hour: number;
  /** The same as a clock time, `HH:MM`. */
  at: string;
  /** Its headline, and the headline's language (BCP 47). */
  title: string;
  lang: string;
  /** Its wave height now, computed by `@bd/core`; shown rounded. */
  height: number;
}

/**
 * What the chart's width stands for, when it is not one day from midnight
 * (the last 24 hours, the last 7 days). The chart is always 24 units wide;
 * the page places each wave on that scale and says here what the scale
 * reads as.
 */
export interface TideAxis {
  /** The ticks under the waterline, in chart hours (0 to 24); a `major` one is longer. */
  ticks: readonly { at: number; major: boolean }[];
  /** The labels under the ticks; a `minor` one shows from 960px only. */
  labels: readonly { at: number; text: string; minor?: boolean }[];
  /** The time a chart hour stands for, as high water's label says it. */
  time: (hour: number) => string;
}

export interface TideTableProps {
  /** The waves formed today, in any order. */
  waves: readonly TideWave[];
  /** The edition's hour of the day, 0 to 24: where the surface ends. */
  now: number;
  /** The chart's one-line summary for a screen reader. */
  summary: string;
  /** The label over the line at `now`. */
  nowLabel: string;
  /** The label over the hours after `now`. */
  laterLabel: string;
  /** High water's label, given its time as `HH:MM` (or as `axis.time` says it). */
  highWaterLabel: (time: string) => string;
  /** Left out, the chart is one day: a tick an hour, a clock time every three. */
  axis?: TideAxis;
}

/** Where the text sits, in pixels from the top (board 01). */
const NOW_LABEL_Y = 22;
const NOW_LINE_TOP = 30;
const LATER_LABEL_Y = 150;
const HOUR_LABEL_Y = 252;
const TICK = 4;
const MAJOR_TICK = 8;
/** High water's level line and label, above the highest point. */
const HIGH_LINE = -26;
const HIGH_LABEL = -34;
/** How far short of the highest point the level line stops, in hours. */
const HIGH_LINE_SHORT = 0.75;
/** "still to come" only where the rest of the day has room for it. */
const LATER_MIN_HOURS = 6;

const HOUR_MARKS = Array.from({ length: HOURS + 1 }, (_, h) => h);
const HOUR_LABELS = HOUR_MARKS.filter((h) => h % 3 === 0);
/** One day from midnight. */
const DAY: TideAxis = {
  ticks: HOUR_MARKS.map((h) => ({ at: h, major: h % 3 === 0 })),
  labels: HOUR_LABELS.map((h) => ({ at: h, text: clock(h), minor: h % 6 !== 0 })),
  time: clock,
};

export function TideTable(props: TideTableProps): VNode {
  const now = Math.min(Math.max(props.now, 0), HOURS);
  const axis = props.axis ?? DAY;
  const waves = props.waves
    .map((w) => ({ ...w, hour: Math.min(Math.max(w.hour, 0), now) }))
    .sort((a, b) => a.hour - b.hour);
  const high = highWater(waves, now);
  const surface = surfacePath(waves, high.level, now);
  const highY = seaY(waves, high.level, high.hour);
  const marked = marks(waves);
  const dots = marked.map((m) => ({
    hour: m.hour,
    y: seaY(waves, high.level, m.hour),
    count: m.waves.length,
  }));
  const offsets = labelOffsets(dots);
  /** Each wave's dot, by its link. */
  const markOf = new Map(marked.flatMap((m, i) => m.waves.map((w) => [w.href, i] as const)));
  return (
    <div class="TideTable">
      <div class="TideTable-chart">
        <div class="TideTable-plot">
          <svg class="TideTable-svg" role="img" aria-label={props.summary}>
            <svg
              class="TideTable-sea"
              viewBox={`0 0 ${HOURS * PER_HOUR} ${HEIGHT}`}
              preserveAspectRatio="none"
              width="100%"
              height="100%"
              aria-hidden="true"
            >
              <g class="TideTable-crest">
                <path class="TideTable-area" d={areaPath(surface, now)} />
                <path class="TideTable-surface" d={surface} />
              </g>
            </svg>
            {waves.length === 0 ? null : (
              <g>
                <line
                  class="TideTable-high"
                  x1="0"
                  x2={across(Math.max(high.hour - HIGH_LINE_SHORT, 0))}
                  y1={highY + HIGH_LINE}
                  y2={highY + HIGH_LINE}
                />
                <text class="TideTable-highLabel" x="0" y={highY + HIGH_LABEL}>
                  {props.highWaterLabel(axis.time(high.hour))}
                </text>
              </g>
            )}
            {marked.map((m, i) => {
              const y = dots[i]?.y ?? 0;
              const more = m.waves.length - 1;
              return (
                <g key={m.waves[0]?.href} class="TideTable-mark" data-mark={i}>
                  <circle class="TideTable-hit" cx={across(m.hour)} cy={y} />
                  <circle class="TideTable-dot" cx={across(m.hour)} cy={y} />
                  <text class="TideTable-height" x={across(m.hour)} y={y + (offsets[i] ?? 0)}>
                    {Math.round(m.height)}
                    {more > 0 ? <tspan class="TideTable-more">{` +${more}`}</tspan> : null}
                  </text>
                </g>
              );
            })}
            {axis.ticks.map((tick) => (
              <line
                key={tick.at}
                class="TideTable-tick"
                x1={across(tick.at)}
                x2={across(tick.at)}
                y1={WATERLINE}
                y2={WATERLINE + (tick.major ? MAJOR_TICK : TICK)}
              />
            ))}
            <line class="TideTable-waterline" x1="0" x2="100%" y1={WATERLINE} y2={WATERLINE} />
            <line
              class="TideTable-now"
              x1={across(now)}
              x2={across(now)}
              y1={NOW_LINE_TOP}
              y2={WATERLINE}
            />
            <text class="TideTable-nowLabel" x={across(now)} y={NOW_LABEL_Y}>
              {props.nowLabel}
            </text>
            {HOURS - now < LATER_MIN_HOURS ? null : (
              <text class="TideTable-later" x={across((now + HOURS) / 2)} y={LATER_LABEL_Y}>
                {props.laterLabel}
              </text>
            )}
            {axis.labels.map((label) => (
              <text
                key={label.at}
                class={
                  label.minor === true ? "TideTable-hour TideTable-hour-odd" : "TideTable-hour"
                }
                x={across(label.at)}
                y={HOUR_LABEL_Y}
              >
                {label.text}
              </text>
            ))}
          </svg>
          <TideTip />
        </div>
      </div>
      <ol class="TideTable-list">
        {[...waves].reverse().map((w) => (
          <li key={w.href} class="TideTable-item" data-mark={markOf.get(w.href)}>
            <a class="TideTable-link" href={w.href}>
              <span class="TideTable-at">{w.at}</span>
              <span class="TideTable-title" lang={w.lang}>
                {w.title}
              </span>
              <span class="TideTable-wave">{Math.round(w.height)}</span>
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}
