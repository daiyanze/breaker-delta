/** @jsxImportSource preact */
/**
 * The runs a page offers as small papers: the editions tile of the mosaic
 * and the rack of the newspaper box. The newsstand itself and its Back
 * issues drawer are off every page for now (owner, 2026-12-19); the
 * `Newsstand` and `BackIssues` components stay in `@bd/ui`.
 *
 * The papers are the last finished runs (`printed` slots), however far apart
 * the run interval sets them: a day's list holds only that day's, so the
 * lists of earlier days are read until there are enough papers, within the
 * `editionDays` days offered. The next edition is the contract's `nextRunAt`.
 *
 * Each run has its own address, `/edition/<slot>`, and every paper links to
 * its own, the newest too; `/` is always the latest. A link shows its run
 * for as long as the run's day is among the last `editionDays` days (the
 * setting, 7 by default, today included); after that it is a 404, as an
 * older run is no edition (ADR 0015).
 */
import type { EditionList, Language, ReadQueries, SiteMeta } from "@bd/contracts";
import type { EditionPaperProps, NextEditionProps } from "@bd/ui/patterns";
import { pathIn } from "../languages.ts";
import type { Translate } from "../strings/index.ts";
import { type LocalTime, localTime } from "./strip.tsx";

export type Run = EditionList["slots"][number];

/** The front page of one run. */
export const editionPath = (slot: string) => `/edition/${slot}`;

const printed = (list: EditionList): Run[] => list.slots.filter((s) => s.status === "printed");

/** The last `count` finished runs, oldest first; fewer when the offered days hold fewer. */
export async function lastRuns(
  queries: Pick<ReadQueries, "editionList">,
  count: number,
): Promise<Run[]> {
  const latest = await queries.editionList();
  if (latest === null) return [];
  let runs = printed(latest);
  for (const { day, exists } of latest.days) {
    if (runs.length >= count) break;
    if (!exists || day >= latest.day) continue;
    const list = await queries.editionList({ day });
    if (list !== null) runs = [...printed(list), ...runs];
  }
  return runs.slice(-count);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** A calendar day, "Nov 19". */
function dayName(day: Pick<LocalTime, "month" | "day">, t: Translate): string {
  return t("newsstand.day", { month: t(`month.short.${day.month}`), day: day.day });
}

/** The run's calendar day in the site's time zone, "Nov 19". */
export function editionDay(startsAt: string, timeZone: string, t: Translate): string {
  return dayName(localTime(new Date(startsAt), timeZone), t);
}

/**
 * One run as a small paper. `newest` is the newest run on show: a time
 * alone is that run's day, and an earlier day is named. `current` is the
 * slot of the edition the page shows.
 */
export function paperOf(
  run: Run,
  newest: Run,
  current: string,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
): EditionPaperProps {
  const day = (r: Run) => editionDay(r.startsAt, meta.timeZone, t);
  // A run with no wave says so in words, not a 0 (#137).
  const up =
    run.waveCount === 0 ? t("newsstand.up.none") : t("newsstand.up", { count: run.waveCount });
  const label = run.label;
  return {
    href: pathIn(editionPath(run.slot), lang, meta),
    label:
      day(run) === day(newest)
        ? t("newsstand.open", { label, up })
        : t("newsstand.open.day", { label, up, day: day(run) }),
    time: label,
    heights: run.top.map((wave) => wave.height),
    formed: run.top[0]?.formedToday === true,
    up,
    current: run.slot === current,
  };
}

/** The next run's time and the countdown's words; the island counts on the reader's clock. */
export function nextEdition(meta: SiteMeta, t: Translate): NextEditionProps {
  const at = localTime(new Date(meta.nextRunAt), meta.timeZone);
  // The island fills these in: the reader's clock is the browser's.
  const left = { hours: "{hours}", minutes: "{minutes}" };
  return {
    name: t("newsstand.next"),
    at: meta.nextRunAt,
    time: `${pad(at.hour)}:${pad(at.minute)}`,
    inMinutes: t("newsstand.in.minutes", left),
    inHours: t("newsstand.in.hours", left),
    inHoursMinutes: t("newsstand.in.hoursMinutes", left),
    due: t("newsstand.due"),
  };
}
