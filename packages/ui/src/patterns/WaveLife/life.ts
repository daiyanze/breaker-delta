/**
 * The geometry of "The life of a wave" (#126, boards 03 and 04). Pure: times
 * and heights in, path data and places out. The plot is `WIDTH` by `HEIGHT`
 * units, stretched to its box (`preserveAspectRatio="none"`, strokes that do
 * not scale), so one drawing serves every width. Its bottom edge is the
 * waterline; the tallest height reaches `TOP` under its top edge.
 *
 * The labels over the plot cannot cover each other, whatever their text or
 * the width, because they never share a place: the width is `COLUMNS` equal
 * columns, every block of labels is `SPAN` columns wide, and `blocks` gives
 * no two blocks a common column. Within a block each label is a line of its
 * own. The text wraps inside its block. Nothing here measures text.
 */

export const WIDTH = 1000;
/** The plot's height in units: board 03's, from the top of the red line to the waterline. */
export const HEIGHT = 256;
/** Board 03: the line's top at 54, the red line's at 34. */
export const TOP = 20;
/** Room at each end of the plot: board 03's line runs from 70 to 1150 of 1216. */
export const PAD = 56;

export const COLUMNS = 20;
export const SPAN = 4;

/** More points than this are thinned (`thin`). */
export const MAX_POINTS = 400;
const BUCKETS = 100;

export interface LifePoint {
  /** Milliseconds since the epoch. */
  at: number;
  height: number;
}

/** The first and the last instant of the chart: every point and every event is inside. */
export interface LifeSpan {
  from: number;
  to: number;
}

export function lifeSpan(times: readonly number[]): LifeSpan {
  let from = Number.POSITIVE_INFINITY;
  let to = Number.NEGATIVE_INFINITY;
  for (const t of times) {
    if (t < from) from = t;
    if (t > to) to = t;
  }
  return { from, to };
}

/** An instant as a share of the plot's width, 0 to 1; a span of one instant is all at its start. */
export function share(at: number, span: LifeSpan): number {
  const inside = span.to === span.from ? 0 : (at - span.from) / (span.to - span.from);
  return (PAD + inside * (WIDTH - 2 * PAD)) / WIDTH;
}

/**
 * At most four of every bucket of consecutive points, `BUCKETS` or fewer
 * buckets: the first, the lowest, the highest and the last, so the highest
 * and the lowest point of all are kept. `MAX_POINTS` or fewer are all kept.
 */
export function thin(points: readonly LifePoint[]): readonly LifePoint[] {
  if (points.length <= MAX_POINTS) return points;
  const size = Math.ceil(points.length / BUCKETS);
  const out: LifePoint[] = [];
  for (let i = 0; i < points.length; i += size) {
    const bucket = points.slice(i, i + size);
    const heights = bucket.map((p) => p.height);
    const keep = new Set([
      0,
      heights.indexOf(Math.min(...heights)),
      heights.indexOf(Math.max(...heights)),
      bucket.length - 1,
    ]);
    out.push(...bucket.filter((_, k) => keep.has(k)));
  }
  return out;
}

export interface Place {
  x: number;
  y: number;
}

/** A coordinate as it is written: one decimal. */
export const coord = (v: number) => Math.round(v * 10) / 10;

/** The points as places in the plot. Points at one instant are one: the last of them. */
export function places(points: readonly LifePoint[], span: LifeSpan): readonly Place[] {
  const top = points.reduce((max, p) => Math.max(max, p.height), 0) || 1;
  const out: Place[] = [];
  let before = Number.NaN;
  for (const p of thin(points)) {
    if (p.at === before) out.pop();
    out.push({
      x: share(p.at, span) * WIDTH,
      y: HEIGHT - (p.height / top) * (HEIGHT - TOP),
    });
    before = p.at;
  }
  return out;
}

/**
 * The slope of the curve at each place (monotone cubic, the harmonic mean of
 * the two sides): between two places the curve never goes above the higher
 * or below the lower, so the chart shows no height that was not reached.
 */
export function slopes(at: readonly Place[]): number[] {
  const steps = at.slice(1).map((p, i) => {
    const from = at[i] as Place;
    return (p.y - from.y) / (p.x - from.x);
  });
  return at.map((_, i) => {
    const left = steps[i - 1];
    const right = steps[i];
    if (left === undefined || right === undefined) return left ?? right ?? 0;
    return left * right <= 0 ? 0 : (2 * left * right) / (left + right);
  });
}

/** The line through the places. One place is a point: no line. */
export function linePath(at: readonly Place[]): string {
  const [first, ...rest] = at;
  if (first === undefined || rest.length === 0) return "";
  const m = slopes(at);
  let d = `M${coord(first.x)},${coord(first.y)}`;
  rest.forEach((p, i) => {
    const from = at[i] as Place;
    const third = (p.x - from.x) / 3;
    const c1 = `${coord(from.x + third)},${coord(from.y + third * (m[i] as number))}`;
    const c2 = `${coord(p.x - third)},${coord(p.y - third * (m[i + 1] as number))}`;
    d += ` C${c1} ${c2} ${coord(p.x)},${coord(p.y)}`;
  });
  return d;
}

/** The area between the line and the waterline. */
export function areaPath(at: readonly Place[]): string {
  const line = linePath(at);
  const first = at[0];
  const last = at.at(-1);
  if (line === "" || first === undefined || last === undefined) return "";
  return `${line} L${coord(last.x)},${HEIGHT} L${coord(first.x)},${HEIGHT} Z`;
}

/** Where the curve is at `x`: on the line, or level with its nearest end outside it. */
export function curveY(at: readonly Place[], x: number): number {
  const first = at[0];
  const last = at.at(-1);
  if (first === undefined || last === undefined) return HEIGHT;
  if (x <= first.x) return coord(first.y);
  if (x >= last.x) return coord(last.y);
  const i = at.findIndex((p) => p.x >= x);
  const start = Math.max(i - 2, 0);
  const near = at.slice(start, i + 2);
  const m = slopes(near);
  const a = near[i - 1 - start] as Place;
  const b = near[i - start] as Place;
  const w = b.x - a.x;
  const s = (x - a.x) / w;
  const y =
    (2 * s ** 3 - 3 * s ** 2 + 1) * a.y +
    (s ** 3 - 2 * s ** 2 + s) * w * (m[i - 1 - start] as number) +
    (3 * s ** 2 - 2 * s ** 3) * b.y +
    (s ** 3 - s ** 2) * w * (m[i - start] as number);
  return coord(y);
}

/** One block of labels: the column it starts at, and its events, by index. */
export interface Block {
  column: number;
  events: readonly number[];
}

/**
 * The blocks of labels for events at these shares of the width, in order
 * from left to right. An event starts a block at its own column, or joins
 * the block before it when that one still covers the column. A block that
 * would run past the right edge is moved left, and so are the ones before
 * it that it then meets. Blocks start at least `SPAN` apart, so there are at
 * most `COLUMNS / SPAN` of them and the first never leaves the plot.
 */
export function blocks(shares: readonly number[]): Block[] {
  const out: { column: number; events: number[] }[] = [];
  shares.forEach((x, i) => {
    const column = Math.min(Math.max(Math.floor(x * COLUMNS), 0), COLUMNS - 1);
    const last = out.at(-1);
    if (last !== undefined && column < last.column + SPAN) last.events.push(i);
    else out.push({ column, events: [i] });
  });
  let limit = COLUMNS - SPAN;
  for (const block of [...out].reverse()) {
    block.column = Math.min(block.column, limit);
    limit = block.column - SPAN;
  }
  return out;
}

/** A block's sides in plot units. */
export function sides(block: Block): { left: number; right: number } {
  const left = (block.column / COLUMNS) * WIDTH;
  return { left, right: left + (SPAN / COLUMNS) * WIDTH };
}

/**
 * The block at the plot's right edge ends its labels there when its events
 * are mostly past its middle (board 03's last label); the others start at
 * their left side, near their first event.
 */
export function endsRight(block: Block, shares: readonly number[]): boolean {
  if (block.column !== COLUMNS - SPAN) return false;
  const { left, right } = sides(block);
  const sum = block.events.reduce((all, i) => all + (shares[i] ?? 0) * WIDTH, 0);
  return sum / block.events.length > (left + right) / 2;
}
