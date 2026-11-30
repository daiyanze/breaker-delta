import { describe, expect, test } from "bun:test";
import type { TopicPage } from "@bd/contracts";
import { lifeShare } from "@bd/ui/patterns";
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
    // The count keeps to its counter.
    expect(label("zh", 3, "B")).toBe("X 3\u00a0次，A 至 B");
    expect(label("zh", 3, "A")).toBe("X 3\u00a0次，A");
    expect(label("ja", 3, "B")).toBe("X 3\u00a0回、A から B");
    expect(label("ja", 3, "A")).toBe("X 3\u00a0回、A");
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

  test("the day at its first instant where the clocks skip 00:00, each day once", () => {
    const t = topic({ from: "2026-08-30T09:13:00Z", heights: Array(170).fill(5) });
    expect(labels(t, "America/Santiago")).toEqual([
      "Aug 31",
      "Sep 1",
      "Sep 2",
      "Sep 3",
      "Sep 4",
      "Sep 5",
      "Sep 6",
    ]);
    const ticks = life(t, { timeZone: "America/Santiago" }).ticks;
    // Clocks go from 24:00 on the 5th to 01:00 on the 6th.
    expect(ticks.at(-1)?.at).toBe("2026-09-06T04:00:00.000Z");
    // An hourly axis names that day at 01:00, the first hour it has.
    const short = topic({ from: "2026-09-05T20:00:00Z", heights: Array(20).fill(5) });
    expect(labels(short, "America/Santiago")).toContain("Sep 6");
  });

  test("every day while seven fit, whatever the hour the history ends at", () => {
    const week = ["May 2", "May 3", "May 4", "May 5", "May 6", "May 7", "May 8"];
    for (let hours = 151; hours <= 174; hours++) {
      // From May 1, 18:00 to every hour of May 8.
      const t = topic({ from: "2026-05-01T09:00:00Z", heights: Array(hours).fill(5) });
      expect({ hours, labels: labels(t) }).toEqual({ hours, labels: week });
    }
    const next = topic({ from: "2026-05-01T09:00:00Z", heights: Array(175).fill(5) });
    expect(labels(next)).toEqual(["May 2", "May 4", "May 6", "May 8"]);
  });

  test("a day a time zone left out has no tick of its own", () => {
    // Apia went from December 29 to December 31, 2011.
    const t = topic({ from: "2011-12-28T00:00:00Z", heights: Array(120).fill(5) });
    expect(labels(t, "Pacific/Apia")).toEqual(["Dec 28", "Dec 29", "Dec 31", "Jan 1", "Jan 2"]);
  });

  test("a wave of under two days that meets a new day shows phones its name", () => {
    for (let hours = 13; hours <= 48; hours++) {
      for (let start = 0; start < 24; start++) {
        const from = at("2026-05-02T15:00:00Z", start);
        const { ticks } = life(topic({ from, heights: Array(hours).fill(5) }));
        const shown = ticks.filter((k) => k.phone).map((k) => plain(k.label));
        const days = ticks.filter((k) => /May/.test(k.label));
        if (days.length > 0) expect(shown.some((l) => l.startsWith("May"))).toBe(true);
        // No day: the times are one day's, so none comes twice.
        else expect(new Set(shown).size).toBe(shown.length);
      }
    }
  });

  // How wide a label can be: a digit, a Latin letter or a mark under 0.66 of
  // the size, a Chinese or Japanese character its size (`m` and wider are
  // not in a month's short name). Measured in Chromium: 101.5 of 108.
  const wide = (label: string, size: number) =>
    [...label].reduce(
      (sum, c) => sum + (c === "\u200b" ? 0 : c.charCodeAt(0) > 0x2fff ? size : 0.66 * size),
      0,
    );

  test("no label leaves the screen or meets another, from 280 and on a desk, in any language", () => {
    const histories = [1, 2, 3, 5, 13, 24, 30, 47, 48, 49, 100, 165, 170, 336, 720, 1500, 4000];
    histories.push(8700, 8759, 8760, 8761, 8762, 8800, 8900, 9000, 9500, 9900);
    for (const hours of histories) {
      for (const start of [0, 5, 14]) {
        const from = at("2025-11-12T09:13:00Z", start);
        const t = topic({ from, heights: Array(hours).fill(5) });
        for (const lang of ["en", "zh", "ja"] as const) {
          const { ticks, points } = life(t, { lang });
          const span = {
            from: Date.parse(points[0]?.at ?? ""),
            to: Date.parse(points.at(-1)?.at ?? ""),
          };
          expect(ticks.some((k) => k.phone)).toBe(true);
          expect(ticks.length).toBeLessThanOrEqual(hours > 8760 ? 5 : 7);
          // Dates carry their year once one can come twice.
          expect(ticks.every((k) => /\d{4}/.test(k.label))).toBe(hours > 8760);
          // The screen, its gutter, the size of a label there, and the ticks it shows.
          for (const [screen, gutter, size, all] of [
            [280, 20, 13, false],
            [320, 20, 13, false],
            [959, 20, 13, false],
            [960, 32, 15, true],
          ] as const) {
            let edge = 0;
            for (const k of ticks.filter((tick) => all || tick.phone)) {
              const x = gutter + lifeShare(Date.parse(k.at), span) * (screen - 2 * gutter);
              const half = wide(k.label, size) / 2;
              const where = { hours, start, lang, screen, label: k.label };
              expect({ ...where, left: x - half >= edge }).toEqual({ ...where, left: true });
              expect({ ...where, right: x + half <= screen }).toEqual({ ...where, right: true });
              edge = x + half;
            }
          }
        }
      }
    }
  });

  test("at most seven, inside the chart, however long", () => {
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
    }
  });

  test("a week shows phones every other day (board 04)", () => {
    const { ticks } = life(topic({ heights: Array(165).fill(50) }));
    expect(ticks.filter((k) => k.phone).map((k) => plain(k.label))).toEqual([
      "Nov 13",
      "Nov 15",
      "Nov 17",
      "Nov 19",
    ]);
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
