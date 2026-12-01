/** @jsxImportSource preact */
/**
 * "The life of a wave" (#126, boards 03 and 04): the wave's height over
 * time, with its moments written over the chart in italics on desktop and
 * listed under it on phones. The geometry, and why no two labels can cover
 * each other, is `life.ts`.
 *
 * The plot is one image with a summary. What it shows is also in words, for
 * a screen reader: the list of every moment with its time (the one phones
 * show) and a table of the heights. The labels over the plot repeat the
 * list, so they are not read out. Styles: `WaveLife.css`.
 */
import type { VNode } from "preact";
import { LIFE } from "../../tokens/index.ts";
import {
  areaPath,
  type Block,
  blocks,
  coord,
  curveY,
  endsRight,
  HEIGHT,
  lifeSpan,
  linePath,
  places,
  share,
  sides,
  WIDTH,
} from "./life.ts";

/** One moment of the wave. Every string is finished text in the page's language. */
export interface LifeEvent {
  /** Its instant, ISO 8601. */
  at: string;
  /** The moment the topic became a wave: marked on the waterline, with a line up from it. */
  formed?: boolean;
  /** What happened, "high water, 205". Events of one block with the same text are one label. */
  what: string;
  /** Its day, "Nov 13". */
  day: string;
  /** Its day and time, "Nov 13, 21:00". */
  time: string;
}

/** A label's parts: `count` events with the same text, from the first one's day to the last one's. */
export interface LifeLabel {
  what: string;
  count: number;
  from: string;
  to: string;
}

export interface LifeTick {
  /** Its instant, ISO 8601. */
  at: string;
  label: string;
  /** Phones show this tick too. */
  phone: boolean;
}

export interface WaveLifeProps {
  /** The heading's id. */
  id: string;
  /** The section's name, read out: the boards show none. */
  name: string;
  /** The wave's height at each run, oldest first. */
  points: readonly { at: string; height: number }[];
  /** Its moments, oldest first. */
  events: readonly LifeEvent[];
  /** The wave formed today: the dot and the label of its forming, and the last dot, are red. */
  formedToday: boolean;
  /** The ticks under the waterline, inside the chart's span (`lifeSpan`). */
  ticks: readonly LifeTick[];
  /** Words a label over the plot. */
  label: (label: LifeLabel) => string;
  /** The plot's summary for a screen reader. */
  summary: string;
  /** The heights as a table, read out. */
  table: {
    caption: string;
    head: readonly string[];
    rows: readonly (readonly string[])[];
  };
  /** The line under the chart. */
  note: string;
}

const TICK = Number.parseFloat(LIFE.tick);
const TICK_LABEL_Y = Number.parseFloat(LIFE.tickLabel);

/** A dot: a line of no length with round ends, which a stretched plot keeps round. */
function Dot(props: { kind: string; x: number; y: number }): VNode {
  const d = `M${props.x},${props.y}h0`;
  return (
    <g class={`WaveLife-dot ${props.kind}`}>
      <path class="WaveLife-dot-edge" d={d} />
      <path class="WaveLife-dot-fill" d={d} />
    </g>
  );
}

/** A line of the plot; nothing when there is nothing to draw. */
function Path(props: { class: string; d: string }): VNode | null {
  return props.d === "" ? null : <path class={props.class} d={props.d} />;
}

type Merged = LifeLabel & { formed: boolean };

/** A block's events as labels: the ones with the same text are one, where the first of them is. */
function merged(events: readonly LifeEvent[]): Merged[] {
  const out = new Map<string, Merged>();
  for (const e of events) {
    const same = out.get(e.what);
    if (same === undefined) {
      const formed = e.formed === true;
      out.set(e.what, { what: e.what, count: 1, from: e.day, to: e.day, formed });
    } else {
      same.count += 1;
      same.to = e.day;
    }
  }
  return [...out.values()];
}

/** The labels over the plot, for the eye only: the list says the same. */
function Labels(props: {
  placed: readonly Block[];
  shares: readonly number[];
  events: readonly LifeEvent[];
  label: WaveLifeProps["label"];
}): VNode | null {
  const { placed, shares, events } = props;
  if (placed.length === 0) return null;
  return (
    <div class="WaveLife-labels" aria-hidden="true">
      {placed.map((block) => (
        <div
          key={block.column}
          class={`WaveLife-block${endsRight(block, shares) ? " WaveLife-block-end" : ""}`}
          data-column={block.column}
        >
          {merged(block.events.map((i) => events[i] as LifeEvent)).map((l) => (
            <p key={l.what} class={`WaveLife-label${l.formed ? " WaveLife-became" : ""}`}>
              {props.label(l)}
            </p>
          ))}
        </div>
      ))}
    </div>
  );
}

export function WaveLife(props: WaveLifeProps): VNode {
  const { events } = props;
  const points = props.points.map((p) => ({ at: Date.parse(p.at), height: p.height }));
  const times = events.map((e) => Date.parse(e.at));
  const span = lifeSpan([...points.map((p) => p.at), ...times]);
  const line = places(points, span);
  const last = line.at(-1);
  const shares = times.map((at) => share(at, span));
  const placed = blocks(shares);
  const marks = events.map((e, i) => {
    const formed = e.formed === true;
    const x = coord((shares[i] as number) * WIDTH);
    const { left, right } = sides(placed.find((b) => b.events.includes(i)) as Block);
    return {
      formed,
      x,
      y: formed ? HEIGHT : curveY(line, x),
      // Where its leader leaves its block: above it, or at the block's nearer side.
      from: Math.min(Math.max(x, left), right),
    };
  });
  const moments = marks.filter((m) => !m.formed);
  const formed = marks.filter((m) => m.formed);
  return (
    <section
      class="WaveLife"
      aria-labelledby={props.id}
      data-today={props.formedToday || undefined}
    >
      <h2 class="WaveLife-name" id={props.id}>
        {props.name}
      </h2>
      <div class="WaveLife-chart">
        <Labels placed={placed} shares={shares} events={events} label={props.label} />
        <svg
          class="WaveLife-plot"
          role="img"
          aria-label={props.summary}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
        >
          <Path class="WaveLife-area" d={areaPath(line)} />
          <Path
            class="WaveLife-leader"
            d={moments.map((m) => `M${m.from},0L${m.x},${m.y}`).join("")}
          />
          <Path class="WaveLife-line" d={linePath(line)} />
          <path class="WaveLife-water" d={`M0,${HEIGHT}H${WIDTH}`} />
          <Path class="WaveLife-formed" d={formed.map((m) => `M${m.x},${HEIGHT}V0`).join("")} />
          {formed.map((m, i) => (
            <Dot key={`formed-${i}`} kind="WaveLife-dot-formed" x={m.x} y={m.y} />
          ))}
          {moments.map((m, i) => (
            <Dot key={`moment-${i}`} kind="WaveLife-dot-moment" x={m.x} y={m.y} />
          ))}
          {last === undefined ? null : (
            <Dot kind="WaveLife-dot-last" x={coord(last.x)} y={coord(last.y)} />
          )}
        </svg>
        <svg class="WaveLife-axis" aria-hidden="true">
          {props.ticks.map((tick) => {
            const x = `${Math.round(share(Date.parse(tick.at), span) * 1e5) / 1e3}%`;
            return (
              <g key={tick.at} class={`WaveLife-tick${tick.phone ? "" : " WaveLife-tick-wide"}`}>
                <line class="WaveLife-tick-mark" x1={x} x2={x} y1="0" y2={TICK} />
                <text class="WaveLife-tick-label" x={x} y={TICK_LABEL_Y}>
                  {tick.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {events.length === 0 ? null : (
        <ol class="WaveLife-list">
          {events.map((e, i) => (
            <li key={`${e.at}-${i}`} class="WaveLife-item">
              <time class="WaveLife-time" dateTime={e.at}>
                {e.time}
              </time>{" "}
              <span class={`WaveLife-what${e.formed === true ? " WaveLife-became" : ""}`}>
                {e.what}
              </span>
            </li>
          ))}
        </ol>
      )}
      <div class="WaveLife-table">
        <table>
          <caption>{props.table.caption}</caption>
          <thead>
            <tr>
              {props.table.head.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {props.table.rows.map(([first, ...cells], i) => (
              <tr key={`row-${i}`}>
                <th scope="row">{first}</th>
                {cells.map((c, k) => (
                  <td key={`cell-${k}`}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p class="WaveLife-note">{props.note}</p>
    </section>
  );
}
