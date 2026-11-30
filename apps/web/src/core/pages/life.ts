/**
 * "The life of a wave" on the topic page (#126), from the topic's
 * `history`: one point per run, and its annotations. Two moments the topic
 * has in fields of its own are added when the annotations leave them out:
 * the forming (`formedAt`) and, with more than one point, the peak
 * (`peak`). Every height is the data's, shown whole; every time is the
 * site's.
 */
import type { TopicPage } from "@bd/contracts";
import {
  type LifeEvent,
  type LifeSpan,
  type LifeTick,
  lifeShare,
  lifeSpan,
  type WaveLifeProps,
} from "@bd/ui/patterns";
import type { Translate } from "../strings/index.ts";
import { type LocalTime, localTime } from "./strip.tsx";

type Topic = Pick<TopicPage, "history" | "formedAt" | "peak">;
type Annotation = Topic["history"]["annotations"][number];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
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

/**
 * Room for a tick's label on phones, as shares of the plot's width: how far
 * apart two must be, and how far from either side. From a screen of 280,
 * where the plot is 240: a day or a time at the label size is under 60 wide
 * in every language, and may reach into the page's gutter; a date with its
 * year is under 104.
 */
const PHONE_ROOM = { apart: 0.25, side: 0 };
const PHONE_ROOM_YEAR = { apart: 0.46, side: 0.16 };

interface Tick {
  at: number;
  label: string;
  /** Its label is a day. */
  day: boolean;
}

/** The first instant of a local day, `days` after the day of `local`: not 00:00 where the clocks skip it. */
function dayStart(local: LocalTime, days: number, words: Wording): number {
  const day = Date.UTC(local.year, local.month - 1, local.day + days);
  const before = (at: number) => {
    const l = words.local(at);
    return Date.UTC(l.year, l.month - 1, l.day) < day;
  };
  // Time zones are at most 14 hours ahead and 12 behind. To the minute.
  let out = day - 15 * HOUR;
  let on = day + 13 * HOUR;
  while (on - out > MINUTE) {
    const middle = out + Math.floor((on - out) / 2 / MINUTE) * MINUTE;
    if (before(middle)) out = middle;
    else on = middle;
  }
  return on;
}

/** The whole local hours in the span, with the first one of each day marked. */
function hourTicks(span: LifeSpan, max: number, words: Wording): Tick[] {
  const { from, to } = span;
  const start = words.local(from);
  const hours: { at: number; local: LocalTime; first: boolean }[] = [];
  for (let at = (Math.floor(from / MINUTE) - start.minute) * MINUTE; at <= to; at += HOUR) {
    if (at < from) continue;
    const local = words.local(at);
    hours.push({ at, local, first: words.local(at - HOUR).day !== local.day });
  }
  for (const step of HOUR_STEPS) {
    const some = hours.filter((h) => h.first || h.local.hour % step === 0);
    if (some.length <= max && some.length > 0) {
      return some.map(({ at, local, first }) => ({
        at,
        label: first ? words.dayOf(local) : words.clock(local),
        day: first,
      }));
    }
  }
  return [{ at: from, label: words.clock(start), day: false }];
}

/** The days that start in the span, every `step`th from tomorrow's; null when more than `max` do. */
function everyDay(span: LifeSpan, step: number, max: number, words: Wording): Tick[] | null {
  const start = words.local(span.from);
  const out: Tick[] = [];
  for (let d = 1; ; d += step) {
    const at = dayStart(start, d, words);
    if (at > span.to) return out;
    // A day a time zone left out starts when the next one does.
    if (at === out.at(-1)?.at) continue;
    if (out.length === max) return null;
    out.push({ at, label: words.dayOf(words.local(at)), day: true });
  }
}

/** Every day, every other day, or every so many weeks: the first that fits. */
function dayTicks(span: LifeSpan, max: number, words: Wording): Tick[] {
  for (let step = 1; ; step = step === 1 ? 2 : step === 2 ? 7 : step + 7) {
    const ticks = everyDay(span, step, max, words);
    if (ticks !== null) return ticks;
  }
}

/**
 * The ticks phones show: one that is a day, where there is one, and from it
 * to both sides the ones whose labels have room.
 */
function onPhones(ticks: readonly Tick[], span: LifeSpan, year: boolean): Set<Tick> {
  const room = year ? PHONE_ROOM_YEAR : PHONE_ROOM;
  const at = (tick: Tick) => lifeShare(tick.at, span);
  const fit = ticks.filter((k) => at(k) >= room.side && at(k) <= 1 - room.side);
  const anchor = fit.find((k) => k.day) ?? fit[0];
  if (anchor === undefined) return new Set();
  const kept = [anchor];
  for (const k of fit) {
    if (kept.every((other) => Math.abs(at(k) - at(other)) >= room.apart)) kept.push(k);
  }
  return new Set(kept);
}

/**
 * The ticks between `from` and `to`, `max` at most: whole hours for a wave
 * of under two days, else days, each step the smallest that does; a day's
 * tick is its first instant in the site's time zone. With no whole hour
 * inside, the first instant. Phones show the ones with room (`onPhones`).
 */
export function lifeTicks(span: LifeSpan, words: Wording, year: boolean): LifeTick[] {
  const max = year ? 5 : 7;
  const ticks =
    span.to - span.from < 2 * DAY ? hourTicks(span, max, words) : dayTicks(span, max, words);
  const phone = onPhones(ticks, span, year);
  return ticks.map((k) => ({
    at: new Date(k.at).toISOString(),
    label: k.label,
    phone: phone.has(k),
  }));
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
