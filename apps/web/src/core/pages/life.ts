/**
 * "The life of a wave" on the topic page (#126), from the topic's
 * `history`: one point per run, and its annotations. Two moments the topic
 * has in fields of its own are added when the annotations leave them out:
 * the forming (`formedAt`) and, with more than one point, the peak
 * (`peak`). Every height is the data's, shown whole; every time is the
 * site's.
 */
import type { TopicPage } from "@bd/contracts";
import { type LifeEvent, type LifeTick, lifeSpan, type WaveLifeProps } from "@bd/ui/patterns";
import type { Translate } from "../strings/index.ts";
import { type LocalTime, localTime } from "./strip.tsx";

type Topic = Pick<TopicPage, "history" | "formedAt" | "peak">;
type Annotation = Topic["history"]["annotations"][number];

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** From this span on a date can come twice, so dates carry their year. */
const YEAR = 365 * DAY;
/** At most this many rows are scans; a longer history has a row a day. */
const SCAN_ROWS = 24;

interface LifeOptions {
  formedToday: boolean;
  /** The site's IANA time zone. */
  timeZone: string;
  t: Translate;
}

/** An instant's day and time, worded; with its year when `year`. */
function wording(timeZone: string, year: boolean, t: Translate) {
  const dayOf = (l: Pick<LocalTime, "year" | "month" | "day">) => {
    const month = t(`month.short.${l.month}`);
    return year
      ? t("life.day.year", { month, day: l.day, year: l.year })
      : t("life.day", { month, day: l.day });
  };
  const clock = (l: LocalTime) =>
    `${String(l.hour).padStart(2, "0")}:${String(l.minute).padStart(2, "0")}`;
  return {
    local: (at: number) => localTime(new Date(at), timeZone),
    dayOf,
    clock,
    timeOf: (l: LocalTime) => t("life.time", { day: dayOf(l), time: clock(l) }),
  };
}
type Wording = ReturnType<typeof wording>;

/** The annotations, with the forming and the peak, oldest first; at one instant the forming leads. */
export function moments(topic: Topic): Annotation[] {
  const { annotations, points } = topic.history;
  const has = (kind: Annotation["kind"]) => annotations.some((a) => a.kind === kind);
  const all = [...annotations];
  if (!has("formed")) all.unshift({ at: topic.formedAt, kind: "formed" });
  if (!has("peak") && points.length > 1) all.push({ at: topic.peak.at, kind: "peak" });
  const first = (a: Annotation) => (a.kind === "formed" ? 0 : 1);
  return all.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || first(a) - first(b));
}

/** The height at `at`: the last point's up to then, else the first one's. */
function heightAt(topic: Topic, at: string): number {
  if (Date.parse(at) === Date.parse(topic.peak.at)) return topic.peak.height;
  const before = topic.history.points.filter((p) => Date.parse(p.at) <= Date.parse(at)).at(-1);
  return (before ?? topic.history.points[0] ?? topic.peak).height;
}

function event(a: Annotation, topic: Topic, words: Wording, t: Translate): LifeEvent {
  const local = words.local(Date.parse(a.at));
  return {
    at: a.at,
    ...(a.kind === "formed" ? { formed: true } : {}),
    what:
      a.kind === "peak"
        ? t("life.event.peak", { height: Math.round(heightAt(topic, a.at)) })
        : t(`life.event.${a.kind}`),
    day: words.dayOf(local),
    time: words.timeOf(local),
  };
}

// --------------------------------------------------------------- the ticks

const HOUR_STEPS = [1, 2, 3, 6, 12] as const;

/** The instant a local day starts, `days` after the day of `local`. */
function midnight(local: LocalTime, days: number, words: Wording): number {
  const wall = Date.UTC(local.year, local.month - 1, local.day + days);
  let at = wall;
  // Twice: the first guess can be on the other side of a change of the clocks.
  for (let i = 0; i < 2; i++) {
    const l = words.local(at);
    at -= Date.UTC(l.year, l.month - 1, l.day, l.hour, l.minute) - wall;
  }
  return at;
}

/**
 * The ticks between `from` and `to`: whole hours while at most `max` fit,
 * else days, each step the smallest that does. A day's tick is its first
 * instant in the site's time zone. On phones every other tick, so their
 * labels have twice the room. With no whole hour inside, the first instant.
 */
export function lifeTicks(
  span: { from: number; to: number },
  words: Wording,
  year: boolean,
): LifeTick[] {
  const { from, to } = span;
  const max = year ? 5 : 7;
  const every = year ? 3 : 2;
  const start = words.local(from);
  const wholeHour = (Math.floor(from / 60_000) - start.minute) * 60_000;
  const tick = (at: number, label: string) => ({ at: new Date(at).toISOString(), label });
  const phones = (ticks: { at: string; label: string }[]) =>
    ticks.map((k, i) => ({ ...k, phone: i % every === 0 }));

  if (to - from < 2 * DAY) {
    const hours: { at: number; local: LocalTime }[] = [];
    for (let at = wholeHour; at <= to; at += HOUR) {
      if (at >= from) hours.push({ at, local: words.local(at) });
    }
    for (const step of HOUR_STEPS) {
      const some = hours.filter((h) => h.local.hour % step === 0);
      if (some.length > max) continue;
      if (some.length === 0) return phones([tick(from, words.clock(start))]);
      return phones(
        some.map((h) =>
          tick(h.at, h.local.hour === 0 ? words.dayOf(h.local) : words.clock(h.local)),
        ),
      );
    }
  }
  // The days that start inside the span, the first of them tomorrow's.
  const days = Math.floor((to - midnight(start, 1, words)) / DAY) + 1;
  let step = 1;
  while (Math.ceil(days / step) > max) step = step === 1 ? 2 : step === 2 ? 7 : step + 7;
  const out: { at: string; label: string }[] = [];
  for (let d = 1; d <= days; d += step) {
    const at = midnight(start, d, words);
    if (at <= to) out.push(tick(at, words.dayOf(words.local(at))));
  }
  return phones(out);
}

// --------------------------------------------------------------- the table

/** Every scan while there are few; else every day's highest, lowest and last height. */
function table(topic: Topic, words: Wording, t: Translate): WaveLifeProps["table"] {
  const { points } = topic.history;
  const whole = (n: number) => String(Math.round(n));
  if (points.length <= SCAN_ROWS) {
    return {
      caption: t("life.table"),
      head: [t("life.table.time"), t("life.table.height")],
      rows: points.map((p) => [words.timeOf(words.local(Date.parse(p.at))), whole(p.height)]),
    };
  }
  const days = new Map<string, { day: string; high: number; low: number; last: number }>();
  for (const p of points) {
    const l = words.local(Date.parse(p.at));
    const key = `${l.year}-${l.month}-${l.day}`;
    const d = days.get(key);
    if (d === undefined) {
      days.set(key, { day: words.dayOf(l), high: p.height, low: p.height, last: p.height });
    } else {
      d.high = Math.max(d.high, p.height);
      d.low = Math.min(d.low, p.height);
      d.last = p.height;
    }
  }
  return {
    caption: t("life.table.days"),
    head: [t("life.table.day"), t("life.table.high"), t("life.table.low"), t("life.table.last")],
    rows: [...days.values()].map((d) => [d.day, whole(d.high), whole(d.low), whole(d.last)]),
  };
}

function summary(topic: Topic, words: Wording, t: Translate): string {
  const { points } = topic.history;
  const first = points[0];
  const last = points.at(-1);
  const time = (at: string) => words.timeOf(words.local(Date.parse(at)));
  if (first === undefined || last === undefined || points.length === 1) {
    const only = first ?? topic.peak;
    return t("life.summary.one", { at: time(only.at), height: Math.round(only.height) });
  }
  return t("life.summary", {
    from: time(first.at),
    to: time(last.at),
    first: Math.round(first.height),
    peak: Math.round(topic.peak.height),
    peakAt: time(topic.peak.at),
    last: Math.round(last.height),
  });
}

export function waveLife(topic: Topic, { formedToday, timeZone, t }: LifeOptions): WaveLifeProps {
  const { points } = topic.history;
  const annotations = moments(topic);
  const span = lifeSpan([...points, ...annotations].map((p) => Date.parse(p.at)));
  const year = span.to - span.from >= YEAR;
  const words = wording(timeZone, year, t);
  return {
    id: "topic-life",
    name: t("life.name"),
    points: points.map((p) => ({ at: p.at, height: p.height })),
    events: annotations.map((a) => event(a, topic, words, t)),
    formedToday,
    ticks: lifeTicks(span, words, year),
    label: ({ what, count, from, to }) =>
      count === 1
        ? t("life.label", { what, day: from })
        : from === to
          ? t("life.label.times", { what, count, day: from })
          : t("life.label.range", { what, count, from, to }),
    summary: summary(topic, words, t),
    table: table(topic, words, t),
    note: t("life.note"),
  };
}
