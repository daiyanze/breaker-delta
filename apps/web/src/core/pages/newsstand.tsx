/** @jsxImportSource preact */
/**
 * The newsstand on the front page (#116): the `Newsstand` of `@bd/ui`, filled
 * from the read contracts.
 *
 * Its papers are the last finished runs (`printed` slots), however far apart
 * the run interval sets them: a day's list holds only that day's, so the
 * lists of earlier days are read until there are enough papers, within the
 * `editionDays` days offered. The next edition is the contract's `nextRunAt`.
 *
 * Each run has its own address, `/edition/<slot>`, and every paper links to
 * its own, the newest too; `/` is always the latest. A link shows its run
 * for as long as the run's day is among the last `editionDays` days (the
 * setting, 7 by default, today included); after that it is a 404, as an
 * older run is no edition (ADR 0015).
 *
 * The Earlier pile opens the Back issues drawer (#117): the days that have
 * an edition among the offered ones (`editionList().days`), and the runs of
 * one day (`editionList({ day })`); the pile counts the days of that row.
 * The day is the page's URL's, `?day=`, which opens the drawer, or else the
 * day of the edition shown. The page
 * reads it like any other: no route of its own, nothing fetched in the
 * browser. Every day's list is read once for the stand and the drawer
 * (`readOnce`), so the drawer reads at most one list more, and on `/` none.
 */
import type { Edition, EditionList, Language, ReadQueries, SiteMeta } from "@bd/contracts";
import {
  BACK_ISSUES_ID,
  type BackIssue,
  type BackIssuesProps,
  type EditionPaperProps,
  Newsstand,
  type NextEditionProps,
} from "@bd/ui/patterns";
import { NEWSSTAND_PAPERS } from "@bd/ui/tokens";
import type { VNode } from "preact";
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

/**
 * The same lists, each day's read once: the stand and the drawer ask for
 * the same days. Today's list is also the one with no day.
 */
export function readOnce(
  queries: Pick<ReadQueries, "editionList">,
): Pick<ReadQueries, "editionList"> {
  let latest: Promise<EditionList | null> | undefined;
  const days = new Map<string, Promise<EditionList | null>>();
  return {
    async editionList(opts) {
      latest ??= queries.editionList();
      const day = opts?.day;
      if (day === undefined || (await latest)?.day === day) return latest;
      const known = days.get(day);
      if (known !== undefined) return known;
      const list = queries.editionList({ day });
      days.set(day, list);
      return list;
    },
  };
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

/** A day of the contracts, "2026-11-19", as numbers. */
function dateOf(day: string) {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, date)).getUTCDay();
  return { month: month as LocalTime["month"], day: date, weekday: weekday as Weekday };
}

type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** The page the newsstand is on, and the day its URL asks the drawer for. */
export interface StandPage {
  /** `/`, or an edition's own path; without a language. */
  path: string;
  /** `?day=`, or null. */
  day: string | null;
}

/** The stand's id: where the newspaper box's "Earlier editions" lands. */
export const NEWSSTAND_ANCHOR = "newsstand";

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

/** The newsstand with `edition` selected; null when no run has a paper. */
export async function newsstand(
  edition: Pick<Edition, "slot" | "label" | "startsAt">,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
  queries: Pick<ReadQueries, "editionList">,
  page: StandPage = { path: "/", day: null },
): Promise<VNode | null> {
  const lists = readOnce(queries);
  const runs = await lastRuns(lists, NEWSSTAND_PAPERS);
  const newest = runs.at(-1);
  const latest = await lists.editionList();
  if (newest === undefined || latest === null) return null;
  const paper = (run: Run) => paperOf(run, newest, edition.slot, meta, lang, t);
  const earlier = await backIssues({ edition, latest, lists, meta, lang, t, page, paper, runs });
  return (
    <Newsstand
      name={t("newsstand.name")}
      title={t("newsstand.title", { label: edition.label })}
      {...(edition.slot === meta.lastSlot
        ? {}
        : {
            back: {
              href: pathIn("/", lang, meta),
              label: t("newsstand.back"),
              short: t("newsstand.back.short"),
            },
          })}
      papersLabel={t("newsstand.papers")}
      papers={runs.reverse().map(paper)}
      next={nextEdition(meta, t)}
      anchor={NEWSSTAND_ANCHOR}
      earlier={earlier}
    />
  );
}

interface Drawer {
  edition: Pick<Edition, "slot" | "label" | "startsAt">;
  /** Today's list, with the offered days. */
  latest: EditionList;
  lists: Pick<ReadQueries, "editionList">;
  meta: SiteMeta;
  lang: Language;
  t: Translate;
  page: StandPage;
  paper: (run: Run) => EditionPaperProps;
  /** The runs on the stand. */
  runs: readonly Run[];
}

/**
 * The Earlier pile and its drawer. The drawer shows the day the URL names
 * when that day is offered and has an edition, and is then open; else the
 * day of the edition shown, closed. Its days are the offered ones with an
 * edition: a day with none has nothing to show.
 */
async function backIssues(d: Drawer): Promise<BackIssuesProps> {
  const { latest, t, lang, meta, page } = d;
  const offered = latest.days.filter((x) => x.exists).map((x) => x.day);
  const asked = page.day !== null && offered.includes(page.day) ? page.day : null;
  const local = localTime(new Date(d.edition.startsAt), meta.timeZone);
  const own = `${local.year}-${pad(local.month)}-${pad(local.day)}`;
  const shown = (await d.lists.editionList({ day: asked ?? own })) ?? latest;
  const onStand = d.runs.some((run) => run.slot === d.edition.slot);
  const issue = (run: Run): BackIssue => {
    if (run.status === "printed") return { kind: "printed", ...d.paper(run) };
    if (run.status === "upcoming") {
      return { kind: "later", time: run.label, text: t("backIssues.later") };
    }
    return { kind: "missed", time: run.label, text: t("backIssues.missed") };
  };
  const dayLabel = (day: string) => {
    if (day === latest.day) return t("backIssues.today");
    const date = dateOf(day);
    return t("backIssues.day", { weekday: t(`weekday.short.${date.weekday}`), day: date.day });
  };
  // The days the row offers; the pile counts the same ones.
  const days = latest.days
    .filter((x) => x.exists || x.day === shown.day)
    .map(({ day }) => ({
      href: pathIn(`${page.path}?day=${day}#${BACK_ISSUES_ID}`, lang, meta),
      label: dayLabel(day),
      current: day === shown.day,
    }));
  const count = days.length;
  return {
    pile: {
      name: t("backIssues.earlier"),
      ...(onStand
        ? { note: t(count === 1 ? "backIssues.days.one" : "backIssues.days", { count }) }
        : { note: d.edition.label, current: true }),
    },
    name: t("backIssues.name"),
    days: {
      label: t("backIssues.dayRow"),
      items: days,
    },
    listLabel: t("backIssues.list", { day: dayName(dateOf(shown.day), t) }),
    issues: shown.slots.map(issue),
    note: t("backIssues.note"),
    close: t("backIssues.close"),
    open: asked !== null && shown.day === asked,
  };
}
