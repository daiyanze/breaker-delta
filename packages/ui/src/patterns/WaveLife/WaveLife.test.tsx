/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import { Document, renderDocument } from "../../runtime/index.ts";
import {
  areaPath,
  blocks,
  COLUMNS,
  curveY,
  endsRight,
  HEIGHT,
  type LifePoint,
  lifeSpan,
  linePath,
  MAX_POINTS,
  PAD,
  places,
  SPAN,
  share,
  sides,
  slopes,
  TOP,
  thin,
  WIDTH,
} from "./life.ts";
import lifeStates from "./WaveLife.states.tsx";
import { WaveLife, type WaveLifeProps } from "./WaveLife.tsx";

function body(node: VNode): string {
  const html = renderDocument(
    <Document lang="en" title="T">
      {node}
    </Document>,
  );
  return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
}

function state(name: string): WaveLifeProps {
  const props = lifeStates.states[name];
  if (props === undefined) throw new Error(`the ${name} state`);
  return props;
}
const shown = (name: string) => body(<WaveLife {...state(name)} />);

/** A generator of numbers from 0 to 1, the same every run. */
function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Shares of every shape: spread, clustered, at one place, at either end. */
function eventSets(): number[][] {
  const sets: number[][] = [
    [],
    [0],
    [1],
    [0, 1],
    Array(50).fill(0.99),
    Array(50).fill(0),
    Array.from({ length: 200 }, (_, i) => i / 199),
    [0, 0.2, 0.4, 0.6, 0.8],
    [0.199, 0.399, 0.599, 0.799, 0.999],
    [0, 0.21, 0.42, 0.63, 0.84],
  ];
  for (let seed = 1; seed <= 2000; seed++) {
    const next = random(seed);
    const n = 1 + Math.floor(next() * 60);
    const centres = Array.from({ length: 1 + Math.floor(next() * 4) }, next);
    const clustered = seed % 2 === 0;
    sets.push(
      Array.from({ length: n }, () => {
        if (!clustered) return next();
        const c = centres[Math.floor(next() * centres.length)] as number;
        return Math.min(1, Math.max(0, c + (next() - 0.5) / 20));
      }).sort((a, b) => a - b),
    );
  }
  return sets;
}

describe("the labels never share a place (issue 126)", () => {
  test("blocks are a column apart or more, inside the plot, whatever the events", () => {
    for (const shares of eventSets()) {
      const out = blocks(shares);
      expect(out.length).toBeLessThanOrEqual(COLUMNS / SPAN);
      for (const [i, b] of out.entries()) {
        expect(b.column).toBeGreaterThanOrEqual(0);
        expect(b.column + SPAN).toBeLessThanOrEqual(COLUMNS);
        const before = out[i - 1];
        // The next block starts where the one before it ends, or later.
        if (before !== undefined) {
          expect(b.column).toBeGreaterThanOrEqual(before.column + SPAN);
        }
      }
    }
  });

  test("the stylesheet's grid has the same columns and the same span", async () => {
    const css = await Bun.file(`${import.meta.dir}/WaveLife.css`).text();
    expect(css).toContain(`grid-template-columns: repeat(${COLUMNS}, minmax(0, 1fr));`);
    expect(css).toContain(`grid-area: 1 / 1 / auto / span ${SPAN};`);
    const starts = [...css.matchAll(/data-column="(\d+)"\] \{\s*grid-column-start: (\d+);/g)];
    expect(starts.map((m) => [Number(m[1]), Number(m[2])])).toEqual(
      Array.from({ length: COLUMNS - SPAN }, (_, i) => [i + 1, i + 2]),
    );
  });

  test("every event is in exactly one block, in order", () => {
    for (const shares of eventSets()) {
      expect(blocks(shares).flatMap((b) => b.events)).toEqual(shares.map((_, i) => i));
    }
  });

  test("a block with room starts at its first event's column", () => {
    expect(blocks([0.06, 0.5]).map((b) => b.column)).toEqual([1, 10]);
    // Four columns is one block; the next column starts another.
    expect(blocks([0, 0.19, 0.2]).map((b) => [b.column, b.events])).toEqual([
      [0, [0, 1]],
      [4, [2]],
    ]);
  });

  test("a block past the right edge moves left, and pushes the one it meets", () => {
    expect(blocks([0.95]).map((b) => b.column)).toEqual([16]);
    expect(blocks([0.7, 0.95]).map((b) => b.column)).toEqual([12, 16]);
    expect(blocks([0.199, 0.399, 0.599, 0.799, 0.999]).map((b) => b.column)).toEqual([
      0, 4, 8, 12, 16,
    ]);
  });

  test("only the block at the right edge ends there, when its events are past its middle", () => {
    const at = (shares: number[]) => blocks(shares).map((b) => endsRight(b, shares));
    expect(at([0.95])).toEqual([true]);
    expect(at([0.82])).toEqual([false]);
    expect(at([0.199, 0.5])).toEqual([false, false]);
    expect(sides({ column: 16, events: [0] })).toEqual({ left: 800, right: 1000 });
  });
});

const H = 3_600_000;
const points = (heights: readonly number[]): LifePoint[] =>
  heights.map((height, i) => ({ at: i * H, height }));
const plot = (ps: readonly LifePoint[]) => places(ps, lifeSpan(ps.map((p) => p.at)));
/** Every number pair of a path. */
const pairs = (d: string) =>
  [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);

describe("the curve", () => {
  test("runs from pad to pad, the tallest at the top, a height of 0 on the waterline", () => {
    const at = plot(points([0, 100, 50]));
    expect(at.map((p) => p.x)).toEqual([PAD, WIDTH / 2, WIDTH - PAD]);
    expect(at.map((p) => p.y)).toEqual([HEIGHT, TOP, HEIGHT - (HEIGHT - TOP) / 2]);
  });

  test("shows no height that was not reached: between two points it stays between them", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const next = random(seed);
      const at = plot(points(Array.from({ length: 30 }, () => next() * 200)));
      for (let i = 1; i < at.length; i++) {
        const a = at[i - 1] as { x: number; y: number };
        const b = at[i] as { x: number; y: number };
        for (let k = 0; k <= 20; k++) {
          const y = curveY(at, a.x + ((b.x - a.x) * k) / 20);
          expect(y).toBeGreaterThanOrEqual(Math.min(a.y, b.y) - 0.1);
          expect(y).toBeLessThanOrEqual(Math.max(a.y, b.y) + 0.1);
        }
      }
    }
  });

  test("a moment's dot is on the drawn line", () => {
    const at = plot(points([10, 80, 60, 61, 140, 20]));
    const m = slopes(at);
    const [, c1, c2] = pairs(linePath(at));
    const a = at[0] as { x: number; y: number };
    const b = at[1] as { x: number; y: number };
    // The middle of a cubic Bézier: (a + 3 c1 + 3 c2 + b) / 8, x is at the middle too.
    const want = (a.y + 3 * (c1?.[1] ?? 0) + 3 * (c2?.[1] ?? 0) + b.y) / 8;
    expect(Math.abs(curveY(at, (a.x + b.x) / 2) - want)).toBeLessThan(0.2);
    expect(m).toHaveLength(6);
  });

  test("outside the points it is level with the nearest end", () => {
    const at = plot(points([100, 50]));
    expect(curveY(at, 0)).toBe(TOP);
    expect(curveY(at, WIDTH)).toBe(HEIGHT - (HEIGHT - TOP) / 2);
    expect(curveY([], 5)).toBe(HEIGHT);
  });

  test("one point, all at one instant, all at height 0: no NaN, no line where there is none", () => {
    expect(linePath(plot(points([126])))).toBe("");
    expect(areaPath(plot(points([126])))).toBe("");
    const twice = places(
      [
        { at: 5, height: 10 },
        { at: 5, height: 20 },
      ],
      { from: 5, to: 5 },
    );
    expect(twice).toEqual([{ x: PAD, y: TOP }]);
    const flat = plot(points([0, 0, 0]));
    expect(flat.map((p) => p.y)).toEqual([HEIGHT, HEIGHT, HEIGHT]);
    expect(linePath(flat)).not.toContain("NaN");
    expect(share(5, { from: 5, to: 5 })).toBe(PAD / WIDTH);
  });

  test("the area closes on the waterline", () => {
    const at = plot(points([1, 2]));
    expect(areaPath(at)).toEndWith(` L${WIDTH - PAD},${HEIGHT} L${PAD},${HEIGHT} Z`);
  });
});

describe("a long history", () => {
  // A year of hourly scans.
  const year = points(Array.from({ length: 8760 }, (_, i) => 50 + 40 * Math.sin(i / 30)));
  year[4321] = { at: 4321 * H, height: 400 };
  year[7000] = { at: 7000 * H, height: 1 };

  test("is thinned, its ends, its peak and its trough kept, in order", () => {
    const few = thin(year);
    expect(few.length).toBeLessThanOrEqual(MAX_POINTS);
    expect(few[0]).toEqual(year[0] as LifePoint);
    expect(few.at(-1)).toEqual(year.at(-1) as LifePoint);
    expect(few).toContainEqual({ at: 4321 * H, height: 400 });
    expect(few).toContainEqual({ at: 7000 * H, height: 1 });
    for (let i = 1; i < few.length; i++) {
      expect((few[i] as LifePoint).at).toBeGreaterThan((few[i - 1] as LifePoint).at);
    }
  });

  test("up to the limit nothing is thinned", () => {
    const some = year.slice(0, MAX_POINTS);
    expect(thin(some)).toBe(some);
  });

  test("the drawing stays small", () => {
    expect(areaPath(plot(year)).length).toBeLessThan(20_000);
  });
});

describe("the life of a wave", () => {
  test("a named section: the heading is read out, the plot is one image with a summary", () => {
    const html = shown("default");
    expect(html).toStartWith(
      '<section class="WaveLife" aria-labelledby="topic-life"><h2 class="WaveLife-name" id="topic-life">The life of a wave</h2>',
    );
    expect(html).toContain(
      '<svg class="WaveLife-plot" role="img" aria-label="Wave height from Nov 12, 18:00 to Nov 19, 14:00: 60 at the first scan, 205 at high water on Nov 13, 21:00, 196 at the last scan." viewBox="0 0 1000 256" preserveAspectRatio="none">',
    );
    expect(html).not.toContain("style=");
  });

  test("the labels: one per moment in its block, for the eye only", () => {
    const html = shown("default");
    const labels = html.slice(html.indexOf('<div class="WaveLife-labels"'), html.indexOf("<svg"));
    expect(labels).toStartWith('<div class="WaveLife-labels" aria-hidden="true">');
    expect([...labels.matchAll(/data-column="(\d+)"/g)].map((m) => m[1])).toEqual([
      "1",
      "5",
      "10",
      "15",
    ]);
    expect(
      [...labels.matchAll(/<p class="WaveLife-label[^"]*">([^<]*)</g)].map((m) =>
        m[1]?.replace("\u00a0", " "),
      ),
    ).toEqual([
      "became a wave, Nov 12",
      "new summary, Nov 12",
      "high water, 205, Nov 13",
      "another topic merged in, Nov 14",
      "new summary, Nov 16",
      "summary corrected, Nov 18",
      "new summary, Nov 19",
    ]);
  });

  test("the text alternative: every moment with its time in the list, the heights in the table", () => {
    const html = shown("default");
    const list = html.slice(html.indexOf('<ol class="WaveLife-list">'), html.indexOf("</ol>"));
    const items = [
      ...list.matchAll(
        /<time class="WaveLife-time" datetime="([^"]+)">([^<]+)<\/time> <span class="[^"]+">([^<]+)</g,
      ),
    ];
    const { events, table } = state("default");
    expect(items.map((m) => [m[1], m[2], m[3]])).toEqual(events.map((e) => [e.at, e.time, e.what]));
    expect(html).toContain(`<caption>${table.caption}</caption>`);
    for (const row of table.rows) {
      const [first, ...cells] = row;
      expect(html).toContain(
        `<tr><th scope="row">${first}</th>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`,
      );
    }
  });

  test("crowded: every moment is in a label and in the list, and no label is said twice", () => {
    const { events } = state("crowded");
    expect(events.length).toBeGreaterThan(60);
    const html = shown("crowded");
    expect(html.match(/<li /g)).toHaveLength(events.length);
    expect(html.match(/WaveLife-dot-(?:moment|formed)"/g)).toHaveLength(events.length);
    const texts = [...html.matchAll(/<p class="WaveLife-label[^"]*">([^<]*)</g)].map(
      (m) => m[1] as string,
    );
    // The counts add up to the events: "new summary 11 times" is eleven of them.
    const said = texts.reduce((n, t) => n + Number(/ (\d+) times,/.exec(t)?.[1] ?? 1), 0);
    expect(said).toBe(events.length);
    // At most one label per text and block.
    const different = new Set(events.map((e) => e.what)).size;
    for (const block of html.split('<div class="WaveLife-block').slice(1)) {
      expect((block.match(/<p /g) ?? []).length).toBeLessThanOrEqual(different);
    }
  });

  test("a dot per moment and one for now; the forming is on the waterline, a line up from it", () => {
    const html = shown("default");
    expect(html.match(/WaveLife-dot-moment"/g)).toHaveLength(6);
    expect(html.match(/WaveLife-dot-formed"/g)).toHaveLength(1);
    expect(html.match(/WaveLife-dot-last"/g)).toHaveLength(1);
    expect(html).toContain(`<path class="WaveLife-formed" d="M56,${HEIGHT}V0"`);
    expect(html).toContain(`<path class="WaveLife-dot-fill" d="M56,${HEIGHT}h0"`);
  });

  test("red is for a wave formed today", () => {
    expect(shown("default")).not.toContain("data-today");
    expect(shown("formed")).toContain(
      '<section class="WaveLife" aria-labelledby="topic-life" data-today="true">',
    );
  });

  test("one point: a dot, no line, no area", () => {
    const html = shown("one");
    expect(html).not.toContain("WaveLife-line");
    expect(html).not.toContain("WaveLife-area");
    expect(html).toContain('<g class="WaveLife-dot WaveLife-dot-last">');
    expect(html).not.toContain("NaN");
  });

  test("no events: no labels and no list, the curve and the table stay", () => {
    const html = shown("no-events");
    expect(html).not.toContain("WaveLife-label");
    expect(html).not.toContain("<ol");
    expect(html).toContain("<table><caption>");
    expect(html).toMatch(/<path class="WaveLife-line" d="M[^"]+"/);
  });

  test("nothing at all still renders", () => {
    const html = body(<WaveLife {...state("no-events")} points={[]} ticks={[]} />);
    expect(html).not.toContain("NaN");
    expect(html).not.toContain("Infinity");
    expect(html).not.toContain("WaveLife-dot-last");
  });

  test("a moment after the last point is inside the chart, level with the line's end", () => {
    const html = body(
      <WaveLife
        {...state("default")}
        points={[
          { at: "2026-11-19T10:00:00Z", height: 50 },
          { at: "2026-11-19T11:00:00Z", height: 100 },
        ]}
        events={[{ at: "2026-11-19T12:00:00Z", what: "x", day: "d", time: "t" }]}
        ticks={[]}
      />,
    );
    expect(html).toContain(`M${WIDTH - PAD},${TOP}h0`);
    expect(html).toContain(`M${WIDTH / 2},${TOP}h0`);
  });

  test("text is text", () => {
    const html = body(
      <WaveLife
        {...state("default")}
        name="<b>"
        note="<i>"
        summary={'"><b>'}
        events={[{ at: "2026-11-13T00:00:00Z", what: "<s>", day: "<d>", time: "<t>" }]}
      />,
    );
    expect(html).not.toMatch(/<(b|i|s|d|t)>/);
  });

  test("its states", () => {
    expect(Object.keys(lifeStates.states)).toEqual([
      "default",
      "formed",
      "one",
      "no-events",
      "flat",
      "crowded",
      "long",
      "zh",
      "ja",
    ]);
  });
});
