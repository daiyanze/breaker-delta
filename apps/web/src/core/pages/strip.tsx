/** @jsxImportSource preact */
/**
 * What every public page's masthead says of the edition, and its tools
 * (owner, 2026-12-19: one row, where the date strip of #109 stood above the
 * masthead before): `Masthead`'s `edition`, filled in from the read
 * contracts in the page's language, and the language menu, the theme switch
 * and the search entry.
 *
 * Its day is the shown run's (`edition.startsAt`) in the site's time zone,
 * or, with no edition, the next run's. The tag is the edition's time; the
 * line after the date has the wave count and, when any formed today, how
 * many. Before the first run there is no tag and the line gives the next
 * run's time, worded as the first scan's (board 17), with words for the
 * count, not a 0 (#137). With no edition after a run (the site stopped
 * longer than it keeps editions), the day is the last scan's, and the line
 * says there is no new edition and when the last scan was. An edition with
 * no wave says so in words too. The issue number and the sea state, which
 * the strip showed, are no longer in the header; the front page's own
 * first line still says the sea state.
 *
 * `Intl` gives only the local date and time as numbers. The names of months
 * and weekdays and the date's form come from the string tables: how a
 * runtime's ICU data writes a full date differs between Bun builds and
 * runtimes (a space before 星期四 on one, none on another).
 */
import type { Edition, SiteMeta } from "@bd/contracts";
import type { MastheadEdition } from "@bd/ui/patterns";
import { SearchEntry, ThemeSwitch } from "@bd/ui/primitives";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteContext } from "../routes.ts";
import { translator } from "../strings/index.ts";

type Month = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface LocalTime {
  year: number;
  month: Month;
  day: number;
  hour: number;
  minute: number;
}

const formats = new Map<string, Intl.DateTimeFormat>();

/** One format per time zone: a chart asks for the local time of hundreds of points. */
function format(timeZone: string): Intl.DateTimeFormat {
  const made = formats.get(timeZone);
  if (made !== undefined) return made;
  const next = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  });
  formats.set(timeZone, next);
  return next;
}

/** `at`'s local date and time in `timeZone`, as numbers. */
export function localTime(at: Date, timeZone: string): LocalTime {
  const parts = format(timeZone).formatToParts(at);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return {
    year: part("year"),
    month: part("month") as Month,
    day: part("day"),
    hour: part("hour"),
    minute: part("minute"),
  };
}

/** The day's number in its year: January 1 is 1. */
export function dayOfYear(d: Pick<LocalTime, "year" | "month" | "day">): number {
  return (Date.UTC(d.year, d.month - 1, d.day) - Date.UTC(d.year, 0, 0)) / 86_400_000;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** `HH:MM`, the local clock time a strip shows. */
export const clockOf = (local: Pick<LocalTime, "hour" | "minute">) =>
  `${pad(local.hour)}:${pad(local.minute)}`;

/**
 * What a page's masthead shows of the edition (`Masthead`'s `edition`) and
 * its tools: the language menu, the theme switch and the search entry.
 */
export interface PageStrip {
  edition: MastheadEdition;
  tools: VNode;
}

export function pageStrip(
  ctx: Pick<RouteContext, "lang">,
  meta: Pick<SiteMeta, "timeZone" | "nextRunAt" | "lastRunAt" | "languages" | "defaultLanguage">,
  edition: Pick<Edition, "startsAt" | "label" | "seaState" | "waveCount" | "formedToday"> | null,
  menu: VNode | null,
): PageStrip {
  const t = translator(ctx.lang);
  // With no edition but a finished run, the site has stopped for longer than
  // it keeps editions (#137, #330): the line shows the last scan's day and
  // time, never a first scan to come.
  const stopped = edition === null && meta.lastRunAt !== null;
  const shown = edition?.startsAt ?? (stopped ? meta.lastRunAt : null) ?? meta.nextRunAt;
  const local = localTime(new Date(shown), meta.timeZone);
  const weekday = new Date(Date.UTC(local.year, local.month - 1, local.day)).getUTCDay() as Weekday;
  const waves = edition?.waveCount ?? 0;
  const count =
    edition === null
      ? t(stopped ? "strip.count.stopped" : "strip.count.none")
      : waves === 0
        ? t("strip.count.zero")
        : t(waves === 1 ? "strip.count.one" : "strip.count.other", { count: waves });
  // The tag names the edition's time, so the line does not say it again.
  const line =
    edition === null
      ? t("bar.line.note", {
          count,
          note: t(stopped ? "strip.last" : "strip.first", { time: clockOf(local) }),
        })
      : edition.formedToday === 0
        ? t("bar.line", { count })
        : t("bar.line.note", { count, note: t("strip.short", { formed: edition.formedToday }) });
  return {
    edition: {
      ...(edition === null ? {} : { tag: t("bar.tag", { time: edition.label }) }),
      date: t("bar.date", {
        weekday: t(`weekday.${weekday}`),
        month: t(`month.short.${local.month}`),
        day: local.day,
      }),
      dateTime: `${local.year}-${pad(local.month)}-${pad(local.day)}`,
      line,
    },
    tools: (
      <>
        {menu}
        <ThemeSwitch toDark={t("theme.toDark")} toLight={t("theme.toLight")} />
        <SearchEntry href={pathIn("/search", ctx.lang, meta)} label={t("search.name")} />
      </>
    ),
  };
}
