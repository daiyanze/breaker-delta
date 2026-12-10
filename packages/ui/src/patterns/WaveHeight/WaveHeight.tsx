/** @jsxImportSource preact */
/**
 * "How tall is a wave?" on the about page (#132, boards 09 and 10): a band
 * whose content is the parts of wave height, each a name and a sentence,
 * then the decay chart and a line under it. The chart draws a sample
 * height of 200 halving with each half-life: 100 after one, 50 after two,
 * on an exact exponential curve. The page names the two marks on the time
 * axis ("24 hours", "48 hours") and the chart, and passes every word.
 * Styles: `WaveHeight.css`.
 */
import type { VNode } from "preact";
import { Band } from "../Band/Band.tsx";

export interface WaveHeightPart {
  /** "Echoes". */
  name: string;
  /** What it counts. */
  text: string;
}

export interface WaveHeightProps {
  /** Unique on the page: the band's id. */
  id: string;
  /** The section's own id, for links into it (`/about#height`). */
  anchor?: string;
  /** The section's name in the rail. */
  name: string;
  /** One sentence under the name. */
  note?: string;
  /** The parts of the height, in order. */
  parts: readonly WaveHeightPart[];
  chart: {
    /** The chart's accessible name: what the curve shows. */
    label: string;
    /** The time axis at one half-life and at two ("24 hours", "48 hours"). */
    first: string;
    second: string;
  };
  /** The line under the chart. */
  caption: string;
}

/** The chart's frame, in its own units: where time starts and ends, and the baseline. */
const LEFT = 20;
const RIGHT = 500;
const BASE = 160;
/** One half-life along the time axis, and the sample start height's rise above the baseline. */
const HALF = 120;
const RISE = 140;
/** The sample start height the labels name. */
const START = 200;

const yAt = (x: number) => BASE - RISE * 0.5 ** ((x - LEFT) / HALF);
const round = (n: number) => Math.round(n * 10) / 10;

/** The curve from the start to the right edge, a point every 10 units. */
const CURVE = Array.from(
  { length: (RIGHT - LEFT) / 10 + 1 },
  (_, k) => `${k === 0 ? "M" : "L"}${LEFT + k * 10},${round(yAt(LEFT + k * 10))}`,
).join(" ");

/** The start and the two half-lives: x, y and the height there. */
const MARKS = [0, 1, 2].map((n) => ({
  x: LEFT + n * HALF,
  y: round(yAt(LEFT + n * HALF)),
  height: START / 2 ** n,
}));

function DecayChart(props: WaveHeightProps["chart"]): VNode {
  const [start, one, two] = MARKS as [(typeof MARKS)[0], (typeof MARKS)[0], (typeof MARKS)[0]];
  return (
    <svg class="WaveHeight-chart" viewBox="0 0 520 196" role="img" aria-label={props.label}>
      <path class="WaveHeight-area" d={`${CURVE} L${RIGHT},${BASE} L${LEFT},${BASE} Z`} />
      <path class="WaveHeight-curve" stroke-width="3.5" d={CURVE} />
      <path class="WaveHeight-axis" stroke-width="2.5" d={`M${LEFT},${BASE} H${RIGHT}`} />
      <path
        class="WaveHeight-guide"
        stroke-width="1.5"
        d={`M${one.x},${one.y} V${BASE} M${two.x},${two.y} V${BASE}`}
      />
      <circle class="WaveHeight-start" cx={start.x} cy={start.y} r="6" />
      <circle class="WaveHeight-mark" cx={one.x} cy={one.y} r="6" />
      <circle class="WaveHeight-mark" cx={two.x} cy={two.y} r="6" />
      {MARKS.map((m) => (
        <text key={m.x} class="WaveHeight-height" x={m.x + 14} y={m.y - 4} font-size="22">
          {m.height}
        </text>
      ))}
      <text class="WaveHeight-time" x={one.x} y="186" text-anchor="middle" font-size="20">
        {props.first}
      </text>
      <text class="WaveHeight-time" x={two.x} y="186" text-anchor="middle" font-size="20">
        {props.second}
      </text>
    </svg>
  );
}

export function WaveHeight(props: WaveHeightProps): VNode {
  return (
    <Band
      id={props.id}
      {...(props.anchor === undefined ? {} : { anchor: props.anchor })}
      name={props.name}
      {...(props.note === undefined ? {} : { note: props.note })}
    >
      <div class="WaveHeight">
        <dl class="WaveHeight-parts">
          {props.parts.map((p) => (
            <div key={p.name} class="WaveHeight-part">
              <dt class="WaveHeight-name">{p.name}</dt>
              <dd class="WaveHeight-text">{p.text}</dd>
            </div>
          ))}
        </dl>
        <DecayChart {...props.chart} />
        <p class="WaveHeight-caption">{props.caption}</p>
      </div>
    </Band>
  );
}
