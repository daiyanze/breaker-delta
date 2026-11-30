import { describe, expect, test } from "bun:test";
import type { TopicPage } from "@bd/contracts";
import { translator } from "../strings/index.ts";
import { moments, waveLife } from "./life.ts";

// #126: what the topic page tells the life-of-a-wave chart.

const HOUR = 3_600_000;
const at = (iso: string, hours = 0) => new Date(Date.parse(iso) + hours * HOUR).toISOString();
const plain = (text: string) => text.replaceAll(" ", " ");

function topic(change: {
  from?: string;
  heights?: readonly number[];
  every?: number;
  annotations?: TopicPage["history"]["annotations"];
  formedAt?: string;
  peak?: { height: number; at: string };
}) {
  const from = change.from ?? "2026-11-12T09:00:00Z";
  const heights = change.heights ?? [60, 90, 80];
  const every = change.every ?? 1;
  const points = heights.map((height, i) => ({
    slot: "20261112T0900",
    at: at(from, i * every),
    height,
  }));
  const top = heights.indexOf(Math.max(...heights));
  return {
    formedAt: change.formedAt ?? from,
    peak: change.peak ?? { height: heights[top] as number, at: at(from, top * every) },
    history: { points, annotations: change.annotations ?? [] },
  };
}

const life = (
  t: ReturnType<typeof topic>,
  opts: { timeZone?: string; lang?: "en" | "zh" | "ja"; formedToday?: boolean } = {},
) =>
  waveLife(t, {
    formedToday: opts.formedToday ?? false,
    timeZone: opts.timeZone ?? "Asia/Tokyo",
    t: translator(opts.lang ?? "en"),
  });
const told = (t: ReturnType<typeof topic>) =>
  life(t).events.map((e) => `${plain(e.time)} ${e.what}`);
const labels = (t: ReturnType<typeof topic>, timeZone?: string) =>
  life(t, timeZone === undefined ? {} : { timeZone }).ticks.map((k) => plain(k.label));

describe("the moments", () => {
  test("the annotations' own, and the forming and the peak the topic has in fields", () => {
    const t = topic({
      annotations: [{ at: "2026-11-12T10:30:00Z", kind: "summary" }],
    });
    expect(told(t)).toEqual([
      "Nov 12, 18:00 became a wave",
      "Nov 12, 19:00 high water, 90",
      "Nov 12, 19:30 new summary",
    ]);
  });

  test("none is added that the annotations already have", () => {
    const t = topic({
      annotations: [
        { at: "2026-11-12T08:00:00Z", kind: "formed" },
        { at: "2026-11-12T10:00:00Z", kind: "peak" },
      ],
    });
    expect(told(t)).toEqual(["Nov 12, 17:00 became a wave", "Nov 12, 19:00 high water, 90"]);
  });

  test("every kind has its words, and at one instant the forming leads", () => {
    const when = "2026-11-12T09:00:00Z";
    const kinds = ["summary", "correction", "withdrawn", "merged", "went_flat", "formed"] as const;
    const t = topic({ annotations: kinds.map((kind) => ({ at: when, kind })), heights: [60] });
    expect(life(t).events.map((e) => e.what)).toEqual([
      "became a wave",
      "new summary",
      "summary corrected",
      "summary withdrawn",
      "another topic merged in",
      "went flat",
    ]);
    expect(life(t).events.map((e) => e.formed)).toEqual([true, ...Array(5).fill(undefined)]);
  });

  test("one point has no high water: it is the height it formed at", () => {
    expect(moments(topic({ heights: [126] })).map((m) => m.kind)).toEqual(["formed"]);
  });

  test("a second peak annotation shows the height of its own scan", () => {
    const t = topic({
      heights: [60, 90.4, 80, 85.6],
      annotations: [
        { at: "2026-11-12T10:00:00Z", kind: "peak" },
        { at: "2026-11-12T12:00:00Z", kind: "peak" },
      ],
    });
    expect(told(t).slice(1)).toEqual([
      "Nov 12, 19:00 high water, 90",
      "Nov 12, 21:00 high water, 86",
    ]);
  });

  test("annotations out of order come out in order", () => {
    const t = topic({
      annotations: [
        { at: "2026-11-12T11:00:00Z", kind: "correction" },
        { at: "2026-11-12T09:30:00Z", kind: "summary" },
      ],
    });
    expect(life(t).events.map((e) => e.what)).toEqual([
      "became a wave",
      "new summary",
      "high water, 90",
      "summary corrected",
    ]);
  });
});

describe("a label", () => {
  const label = (lang: "en" | "zh" | "ja", count: number, to: string) =>
    life(topic({}), { lang }).label({ what: "X", count, from: "A", to });
  test("says its day, how many times, and from when to when", () => {
    expect(label("en", 1, "A")).toBe("X, A");
    expect(label("en", 3, "A")).toBe("X 3 times, A");
    expect(label("en", 3, "B")).toBe("X 3 times, A to B");
    expect(label("zh", 3, "B")).toBe("X 3 次，A 至 B");
    expect(label("ja", 3, "B")).toBe("X 3 回、A から B");
  });
});

describe("the ticks", () => {
  test("a day at its first instant in the site's time zone, at most seven", () => {
    const week = topic({ heights: Array(165).fill(50) });
    expect(labels(week)).toEqual([
      "Nov 13",
      "Nov 14",
      "Nov 15",
      "Nov 16",
      "Nov 17",
      "Nov 18",
      "Nov 19",
    ]);
    expect(life(week).ticks[0]?.at).toBe("2026-11-12T15:00:00.000Z");
    // In New York the same instants are another day's.
    expect(life(week, { timeZone: "America/New_York" }).ticks[0]?.at).toBe(
      "2026-11-13T05:00:00.000Z",
    );
  });

  test("a day stays a day across a change of the clocks", () => {
    const t = topic({ from: "2026-10-30T12:00:00Z", heights: Array(100).fill(50) });
    expect(life(t, { timeZone: "America/New_York" }).ticks.map((k) => k.at)).toEqual([
      "2026-10-31T04:00:00.000Z",
      "2026-11-01T04:00:00.000Z",
      "2026-11-02T05:00:00.000Z",
      "2026-11-03T05:00:00.000Z",
    ]);
  });

  test("hours for a young wave, the day's name at midnight", () => {
    expect(labels(topic({ heights: [1, 2, 3] }))).toEqual(["18:00", "19:00", "20:00"]);
    expect(labels(topic({ heights: Array(20).fill(5) }))).toEqual([
      "18:00",
      "21:00",
      "Nov 13",
      "03:00",
      "06:00",
      "09:00",
      "12:00",
    ]);
    // A time zone half an hour off: the hour is the local one.
    expect(life(topic({}), { timeZone: "Asia/Kolkata" }).ticks.map((k) => k.at)).toEqual([
      "2026-11-12T09:30:00.000Z",
      "2026-11-12T10:30:00.000Z",
    ]);
  });

  test("one point, or no whole hour inside: its first instant's time", () => {
    expect(labels(topic({ heights: [126] }))).toEqual(["18:00"]);
    const short = topic({ from: "2026-11-12T09:10:00Z", heights: [1, 2], every: 0.25 });
    expect(labels(short)).toEqual(["18:10"]);
  });

  test("however long the history, at most seven, inside the chart, and phones have every other", () => {
    for (const days of [2, 3, 7, 8, 14, 15, 30, 60, 100, 200, 364, 365, 800]) {
      const t = topic({ heights: Array(days + 1).fill(9), every: 24 });
      const { ticks } = life(t);
      expect(ticks.length).toBeGreaterThan(0);
      expect(ticks.length).toBeLessThanOrEqual(days >= 365 ? 5 : 7);
      const first = Date.parse(t.history.points[0]?.at ?? "");
      const last = Date.parse(t.history.points.at(-1)?.at ?? "");
      for (const k of ticks) {
        expect(Date.parse(k.at)).toBeGreaterThanOrEqual(first);
        expect(Date.parse(k.at)).toBeLessThanOrEqual(last);
      }
      const every = days >= 365 ? 3 : 2;
      expect(ticks.map((k) => k.phone)).toEqual(ticks.map((_, i) => i % every === 0));
      // Dates carry their year once one can come twice.
      expect(/\d{4}$/.test(ticks[0]?.label ?? "")).toBe(days >= 365);
    }
  });
});

describe("the text alternative", () => {
  test("the summary names the first, the highest and the last height and when", () => {
    expect(plain(life(topic({})).summary)).toBe(
      "Wave height from Nov 12, 18:00 to Nov 12, 20:00: 60 at the first scan, 90 at high water on Nov 12, 19:00, 80 at the last scan.",
    );
    expect(plain(life(topic({ heights: [126] })).summary)).toBe(
      "Wave height at the one scan so far, Nov 12, 18:00: 126.",
    );
  });

  test("the table has every scan while there are few", () => {
    const { table } = life(topic({ heights: Array.from({ length: 24 }, (_, i) => i + 0.4) }));
    expect(table.head).toEqual(["Scan", "Height"]);
    expect(table.rows).toHaveLength(24);
    expect(table.rows[1]?.map(plain)).toEqual(["Nov 12, 19:00", "1"]);
  });

  test("and every day's highest, lowest and last height when there are many", () => {
    const { table } = life(topic({ heights: Array.from({ length: 30 }, (_, i) => 10 + i) }));
    expect(table.head).toEqual(["Day", "Highest", "Lowest", "At the day's last scan"]);
    expect(table.rows.map((r) => r.map(plain))).toEqual([
      ["Nov 12", "15", "10", "15"],
      ["Nov 13", "39", "16", "39"],
    ]);
  });

  test("a year of hourly scans: a row a day, every peak in it", () => {
    const heights = Array.from({ length: 8761 }, (_, i) => (i === 5000 ? 400 : 10 + (i % 24)));
    const { table, points } = life(topic({ heights }));
    expect(points).toHaveLength(8761);
    expect(table.rows).toHaveLength(366);
    expect(table.rows.some((r) => r[1] === "400")).toBe(true);
  });
});

test("Chinese and Japanese have their own words for all of it", () => {
  const t = topic({ annotations: [{ at: "2026-11-12T10:30:00Z", kind: "correction" }] });
  expect(life(t, { lang: "zh" }).events.map((e) => `${e.time} ${e.what}`)).toEqual([
    "11月12日 18:00 成浪",
    "11月12日 19:00 满潮，90",
    "11月12日 19:30 摘要更正",
  ]);
  expect(life(t, { lang: "ja" }).events.map((e) => `${e.time} ${e.what}`)).toEqual([
    "11月12日 18:00 波になる",
    "11月12日 19:00 満潮、90",
    "11月12日 19:30 要約の訂正",
  ]);
});
