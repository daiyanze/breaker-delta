/** @jsxImportSource preact */
/**
 * The tide table band (#121), on the tide page since 2026-12-19 (owner: the
 * tide table is a page of its own; `tide-page.tsx`): the edition's waves formed
 * today, placed at the hour each formed in the site's time zone. Board 19
 * leaves the band out with too few ("the tide table needs more than one new
 * wave"); how few is the `tideMinWaves` setting, read from `SiteMeta` (#303).
 *
 * The band has three ranges (front page redesign, 2026-12; owner,
 * 2026-12-13), each a URL of its own (`?tide=24h`, `?tide=7d`): today as
 * above, and the waves still up that formed in the last 24 hours or the
 * last 7 days before the edition. Those two come from the edition's
 * ranking, which holds only waves that are up, so a wave that has gone
 * flat since is not in them; the band's note says "still up". With a range
 * asked for, the band shows even when it holds no wave.
 */
import type { Edition, Language, RankRow, SiteMeta } from "@bd/contracts";
import { Band, type TideAxis, TideTable, type TideWave } from "@bd/ui/patterns";
import { Filters } from "@bd/ui/primitives";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { Translate } from "../strings/index.ts";

/** An instant's local clock time in `timeZone`: `HH:MM` and the hour of the day as a number. */
export function localClock(instant: string, timeZone: string): { at: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(instant));
  const part = (type: "hour" | "minute") => parts.find((p) => p.type === type)?.value ?? "00";
  const at = `${part("hour")}:${part("minute")}`;
  return { at, hour: Number(part("hour")) + Number(part("minute")) / 60 };
}

/** `HH:MM` as the hour of the day. */
const hourOf = (label: string) => {
  const [hh = "0", mm = "0"] = label.split(":");
  return Number(hh) + Number(mm) / 60;
};

const HOUR_MS = 3_600_000;
/** The chart's width, in its own hours. */
const CHART_HOURS = 24;

/** The band's ranges; `today` is the one with no `?tide=`. */
export const TIDE_RANGES = ["today", "24h", "7d"] as const;
export type TideRange = (typeof TIDE_RANGES)[number];
/** The query parameter that names the range, and the band's id for the links. */
export const TIDE_PARAM = "tide";
export const TIDE_ANCHOR = "tide";
/** The tide page (`tide-page.tsx`). Here, so a module that only links to it imports no page. */
export const TIDE_PATH = "/tide";
/** How many real hours each range before the edition covers. */
const RANGE_HOURS = { "24h": 24, "7d": 168 } as const;

/** The range a `?tide=` value names; anything else is today. */
export function tideRange(value: string | null | undefined): TideRange {
  return TIDE_RANGES.find((r) => r === value) ?? "today";
}

/** A day of the month in `timeZone`, as the page's language writes it. */
const dateOf = (at: number, lang: Language, timeZone: string) =>
  new Intl.DateTimeFormat(lang, { month: "numeric", day: "numeric", timeZone }).format(at);

/**
 * The axis of a range that ends at the edition: `hours` real hours across
 * the chart. 24 hours: a tick an hour and the clock time every three, as
 * on the day's chart. 7 days: a tick and a date at each midnight (found
 * from the edition's clock time, 24 hours apart, so a clock change inside
 * the week moves a tick by its hour), every other date from 960px only.
 */
function rangeAxis(end: number, hours: number, lang: Language, timeZone: string): TideAxis {
  const start = end - hours * HOUR_MS;
  const scale = hours / CHART_HOURS;
  const instant = (h: number) => start + h * scale * HOUR_MS;
  if (hours <= CHART_HOURS) {
    const marks = Array.from({ length: CHART_HOURS + 1 }, (_, h) => h);
    return {
      ticks: marks.map((h) => ({ at: h, major: h % 3 === 0 })),
      labels: marks
        .filter((h) => h % 3 === 0)
        .map((h) => ({
          at: h,
          text: localClock(new Date(instant(h)).toISOString(), timeZone).at,
          minor: h % 6 !== 0,
        })),
      time: (h) => localClock(new Date(instant(h)).toISOString(), timeZone).at,
    };
  }
  const sinceMidnight = localClock(new Date(end).toISOString(), timeZone).hour;
  const midnights: number[] = [];
  for (let at = end - sinceMidnight * HOUR_MS; at >= start; at -= 24 * HOUR_MS) midnights.push(at);
  midnights.reverse();
  const place = (at: number) => (at - start) / HOUR_MS / scale;
  return {
    ticks: midnights.map((at) => ({ at: place(at), major: true })),
    labels: midnights.map((at, i) => ({
      at: place(at),
      // Noon of that day, so the date is the day's whatever the clock did.
      text: dateOf(at + 12 * HOUR_MS, lang, timeZone),
      minor: (midnights.length - 1 - i) % 2 === 1,
    })),
    time: (h) => {
      const at = instant(h);
      return `${dateOf(at, lang, timeZone)} ${localClock(new Date(at).toISOString(), timeZone).at}`;
    },
  };
}

/** The band's link for `range`: this page with that range, at the band. */
function rangeHref(url: URL, range: TideRange): string {
  const params = new URLSearchParams(url.search);
  if (range === "today") params.delete(TIDE_PARAM);
  else params.set(TIDE_PARAM, range);
  const query = params.toString();
  return `${url.pathname}${query === "" ? "" : `?${query}`}#${TIDE_ANCHOR}`;
}

/**
 * The band. Today's range, the one a page shows unasked, has no chart
 * when fewer than `meta.tideMinWaves` waves formed today: left out (null),
 * or with `always` (the tide page, which is nothing without it) the band
 * with a note that says so and the other ranges' links. With `?tide=`
 * naming another range the band always shows, so its links never lead to
 * a page without it.
 */
export function tideBand(
  edition: Edition,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
  headline: (row: RankRow) => { lang: string; text: string },
  url: URL,
  always = false,
): VNode | null {
  const range = tideRange(url.searchParams.get(TIDE_PARAM));
  const rows = new Map(edition.ranking.map((row) => [row.slug, row]));
  const wave = (row: RankRow, formedAt: string, height: number) => {
    const h = headline(row);
    return {
      href: pathIn(`/topic/${row.slug}`, lang, meta),
      title: h.text,
      lang: h.lang,
      height,
      formedAt,
    };
  };
  const filters = (
    <Filters
      label={t("tide.filter")}
      items={TIDE_RANGES.map((r) => ({
        href: rangeHref(url, r),
        label: t(`tide.range.${r}`),
        current: r === range,
      }))}
    />
  );
  if (range === "today") {
    const waves: TideWave[] = [];
    for (const entry of edition.tideTable) {
      const row = rows.get(entry.slug);
      if (row === undefined) continue;
      const { formedAt, ...rest } = wave(row, entry.formedAt, entry.height);
      waves.push({ ...localClock(formedAt, meta.timeZone), ...rest });
    }
    if (waves.length < meta.tideMinWaves) {
      if (!always) return null;
      return (
        <Band
          id="tide"
          anchor={TIDE_ANCHOR}
          name={t("tide.name")}
          note={t("tide.few", { min: meta.tideMinWaves })}
          rail={filters}
          wide
        />
      );
    }
    const times = waves.map((w) => w.at).sort();
    return (
      <Band
        id="tide"
        anchor={TIDE_ANCHOR}
        name={t("tide.name")}
        note={t("tide.note")}
        rail={filters}
        wide
      >
        <TideTable
          waves={waves}
          now={hourOf(edition.label)}
          summary={t("tide.summary", {
            count: waves.length,
            first: times[0] ?? "",
            last: times.at(-1) ?? "",
          })}
          nowLabel={t("tide.now")}
          laterLabel={t("tide.later")}
          highWaterLabel={(time) => t("tide.high", { time })}
        />
      </Band>
    );
  }
  const hours = RANGE_HOURS[range];
  const end = Date.parse(edition.startsAt);
  const start = end - hours * HOUR_MS;
  const axis = rangeAxis(end, hours, lang, meta.timeZone);
  const waves: TideWave[] = [];
  for (const row of edition.ranking) {
    const formed = Date.parse(row.formedAt);
    if (formed <= start || formed > end) continue;
    const { formedAt, ...rest } = wave(row, row.formedAt, row.height);
    const clock = localClock(formedAt, meta.timeZone).at;
    waves.push({
      ...rest,
      hour: ((formed - start) / HOUR_MS) * (CHART_HOURS / hours),
      // Over a week a clock time alone does not say when.
      at: range === "7d" ? `${dateOf(formed, lang, meta.timeZone)} ${clock}` : clock,
    });
  }
  return (
    <Band
      id="tide"
      anchor={TIDE_ANCHOR}
      name={t("tide.name")}
      note={waves.length === 0 ? t("tide.none") : t(`tide.note.${range}`)}
      rail={filters}
      wide
    >
      <TideTable
        waves={waves}
        now={CHART_HOURS}
        summary={t(`tide.summary.${range}`, { count: waves.length })}
        nowLabel={t("tide.now")}
        laterLabel={t("tide.later")}
        highWaterLabel={(time) => t("tide.high", { time })}
        axis={axis}
      />
    </Band>
  );
}
