/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import type { LifePoint } from "./life.ts";
import { type LifeEvent, type LifeLabel, WaveLife, type WaveLifeProps } from "./WaveLife.tsx";

// Board 03's topic, its heights read off the board; the other states change
// what the layout depends on: how many points, how many moments, how close.
const HOUR = 3_600_000;
const START = Date.parse("2026-11-12T18:00:00+09:00");
const iso = (hour: number) => new Date(START + hour * HOUR).toISOString();

/** Heights every hour, straight between the given ones. */
function hourly(knots: readonly (readonly [hour: number, height: number])[]) {
  const out: { at: string; height: number }[] = [];
  knots.forEach(([hour, height], i) => {
    const next = knots[i + 1];
    const steps = next === undefined ? 1 : next[0] - hour;
    for (let k = 0; k < steps; k++) {
      const to = next?.[1] ?? height;
      out.push({ at: iso(hour + k), height: height + ((to - height) * k) / steps });
    }
  });
  return out;
}

const KNOTS = [
  [0, 60],
  [6, 150],
  [27, 205],
  [60, 170],
  [90, 182],
  [144, 120],
  [160, 150],
  [164, 196],
] as const;

type Text = (hour: number, what: string, formed?: boolean) => LifeEvent;
const words =
  (day: (month: number, d: number) => string, time: (day: string, clock: string) => string): Text =>
  (hour, what, formed) => {
    const local = new Date(START + (hour + 9) * HOUR);
    const d = day(local.getUTCMonth() + 1, local.getUTCDate());
    const clock = local.toISOString().slice(11, 16);
    return {
      at: iso(hour),
      what,
      day: d,
      time: time(d, clock),
      ...(formed === true ? { formed: true } : {}),
    };
  };
const en = words(
  (m, d) => `${m === 12 ? "Dec" : "Nov"}\u00a0${d}`,
  (d, c) => `${d}, ${c}`,
);
const zh = words(
  (m, d) => `${m}月${d}日`,
  (d, c) => `${d} ${c}`,
);

const label = ({ what, count, from, to }: LifeLabel) =>
  count === 1
    ? `${what}, ${from}`
    : from === to
      ? `${what} ${count} times, ${from}`
      : `${what} ${count} times, ${from} to ${to}`;

const ticks = (word: (day: number) => string) =>
  [13, 14, 15, 16, 17, 18, 19].map((day, i) => ({
    at: iso(6 + i * 24),
    label: word(day),
    phone: i % 2 === 0,
  }));

const table = (points: readonly { at: string; height: number }[]): WaveLifeProps["table"] => ({
  caption: "Wave height at each scan",
  head: ["Scan", "Height"],
  rows: points.map((p) => [p.at, String(Math.round(p.height))]),
});

const POINTS = hourly(KNOTS);

const EN: WaveLifeProps = {
  id: "topic-life",
  name: "The life of a wave",
  points: POINTS,
  events: [
    en(0, "became a wave", true),
    en(0, "new summary"),
    en(27, "high water, 205"),
    en(40, "another topic merged in"),
    en(87, "new summary"),
    en(135.5, "summary corrected"),
    en(164.1, "new summary"),
  ],
  formedToday: false,
  ticks: ticks((d) => `Nov ${d}`),
  label,
  summary:
    "Wave height from Nov 12, 18:00 to Nov 19, 14:00: 60 at the first scan, 205 at high water on Nov 13, 21:00, 196 at the last scan.",
  table: {
    caption: "Wave height day by day",
    head: ["Day", "Highest", "Lowest", "At the day's last scan"],
    rows: [
      ["Nov 12", "148", "60", "135"],
      ["Nov 13", "205", "150", "202"],
      ["Nov 19", "196", "147", "196"],
    ],
  },
  note: "Measured at every scan. With no new echoes the height falls, so it cannot only go up.",
};

const today = [0, 1, 2, 3, 4, 5].map((h, i) => ({
  at: iso(h),
  height: [120, 137, 155, 172, 176, 181][i] ?? 0,
}));

/** Sixty days of a point an hour, and a moment most days. */
const LONG_POINTS: { at: string; height: number }[] = Array.from({ length: 60 * 24 }, (_, h) => ({
  at: iso(h),
  height: 100 + 90 * Math.sin(h / 60) * Math.exp(-h / 900) - h / 20,
})).map((p) => ({ ...p, height: Math.max(p.height, 3) }));

const point = (p: LifePoint) => ({ at: new Date(p.at).toISOString(), height: p.height });

export default states(WaveLife, {
  default: EN,
  formed: {
    ...EN,
    points: today,
    events: [en(0, "became a wave", true), en(4.1, "new summary"), en(5, "high water, 181")],
    formedToday: true,
    ticks: [0, 1, 2, 3, 4, 5].map((h) => ({
      at: iso(h),
      label: `${18 + h}:00`,
      phone: h % 2 === 0,
    })),
    summary:
      "Wave height from Nov 12, 18:00 to Nov 12, 23:00: 120 at the first scan, 181 at high water on Nov 12, 23:00, 181 at the last scan.",
    table: table(today),
  },
  one: {
    ...EN,
    points: [point({ at: START, height: 126 })],
    events: [en(0, "became a wave", true)],
    formedToday: true,
    ticks: [{ at: iso(0), label: "18:00", phone: true }],
    summary: "Wave height at the one scan so far, Nov 12, 18:00: 126.",
    table: table([point({ at: START, height: 126 })]),
  },
  "no-events": { ...EN, events: [] },
  flat: {
    ...EN,
    points: hourly([
      [0, 70],
      [96, 142],
      [144, 19],
      [164, 12],
    ]),
    events: [
      en(0, "became a wave", true),
      en(0, "new summary"),
      en(96, "high water, 142"),
      en(144, "went flat"),
    ],
  },
  crowded: {
    ...EN,
    events: [
      en(0, "became a wave", true),
      en(27, "high water, 205"),
      ...Array.from({ length: 48 }, (_, i) => en(1 + i * 3.4, "new summary")),
      ...Array.from({ length: 6 }, (_, i) => en(60 + i, "summary corrected")),
      en(61, "another topic merged in"),
      en(62, "summary withdrawn"),
      en(63, "went flat"),
      ...["new summary", "summary corrected", "summary withdrawn", "went flat"].map((w) =>
        en(164, w),
      ),
    ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
  },
  long: {
    ...EN,
    points: LONG_POINTS,
    events: [
      en(0, "became a wave", true),
      en(94, "high water, 173"),
      ...Array.from({ length: 12 }, (_, i) => en(200 + i * 24, "new summary")),
      en(
        1000,
        "summary corrected, because Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft is one word",
      ),
    ],
    ticks: [0, 1, 2, 3, 4].map((i) => ({
      at: iso(6 + i * 14 * 24),
      label: `Month ${i + 1}`,
      phone: i % 2 === 0,
    })),
  },
  zh: {
    ...EN,
    name: "一个浪的一生",
    events: [
      zh(0, "成浪", true),
      zh(0, "新摘要"),
      zh(27, "满潮，205"),
      zh(40, "并入另一话题"),
      zh(87, "新摘要"),
      zh(135.5, "摘要更正"),
      zh(164.1, "新摘要"),
    ],
    ticks: ticks((d) => `11月${d}日`),
    label: ({ what, from }) => `${what}，${from}`,
    summary:
      "11月12日 18:00 到 11月19日 14:00 的浪高：首次扫描 60，11月13日 21:00 满潮 205，最近一次扫描 196。",
    table: {
      caption: "逐日浪高",
      head: ["日期", "最高", "最低", "当天最后一次扫描"],
      rows: [["11月12日", "148", "60", "135"]],
    },
    note: "每次扫描记一次浪高。没有新的回波，浪高就会下降，所以它不会只涨不落。",
  },
  ja: {
    ...EN,
    name: "波の一生",
    events: [
      zh(0, "波になる", true),
      zh(0, "新しい要約"),
      zh(27, "満潮、205"),
      zh(40, "話題を統合"),
      zh(87, "新しい要約"),
      zh(135.5, "要約の訂正"),
      zh(164.1, "新しい要約"),
    ],
    ticks: ticks((d) => `11月${d}日`),
    label: ({ what, from }) => `${what}、${from}`,
    summary:
      "11月12日 18:00 から 11月19日 14:00 までの波高：最初のスキャンで 60、11月13日 21:00 の満潮で 205、最後のスキャンで 196。",
    table: {
      caption: "日ごとの波高",
      head: ["日付", "最高", "最低", "その日の最後のスキャン"],
      rows: [["11月12日", "148", "60", "135"]],
    },
    note: "スキャンのたびに波高を測ります。新しいエコーがなければ波高は下がるので、上がり続けることはありません。",
  },
});
