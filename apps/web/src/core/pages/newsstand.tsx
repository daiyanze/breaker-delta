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
 */
import type { Edition, EditionList, Language, ReadQueries, SiteMeta } from "@bd/contracts";
import { type EditionPaperProps, Newsstand } from "@bd/ui/patterns";
import { NEWSSTAND_PAPERS } from "@bd/ui/tokens";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { Translate } from "../strings/index.ts";
import { localTime } from "./strip.tsx";

type Run = EditionList["slots"][number];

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

/** The run's calendar day in the site's time zone, "Nov 19". */
export function editionDay(startsAt: string, timeZone: string, t: Translate): string {
  const local = localTime(new Date(startsAt), timeZone);
  return t("newsstand.day", { month: t(`month.short.${local.month}`), day: local.day });
}

/** The newsstand with `edition` selected; null when no run has a paper. */
export async function newsstand(
  edition: Pick<Edition, "slot" | "label">,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
  queries: Pick<ReadQueries, "editionList">,
): Promise<VNode | null> {
  const runs = await lastRuns(queries, NEWSSTAND_PAPERS);
  const newest = runs.at(-1);
  if (newest === undefined) return null;
  const day = (run: Run) => editionDay(run.startsAt, meta.timeZone, t);
  const today = day(newest);
  const paper = (run: Run): EditionPaperProps => {
    const up = t("newsstand.up", { count: run.waveCount });
    const label = run.label;
    return {
      href: pathIn(editionPath(run.slot), lang, meta),
      // A time alone is the newest paper's day; an earlier day is named.
      label:
        day(run) === today
          ? t("newsstand.open", { label, up })
          : t("newsstand.open.day", { label, up, day: day(run) }),
      time: label,
      heights: run.top.map((wave) => wave.height),
      formed: run.top[0]?.formedToday === true,
      up,
      current: run.slot === edition.slot,
    };
  };
  const at = localTime(new Date(meta.nextRunAt), meta.timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  // The island fills these in: the reader's clock is the browser's.
  const left = { hours: "{hours}", minutes: "{minutes}" };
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
      next={{
        name: t("newsstand.next"),
        at: meta.nextRunAt,
        time: `${pad(at.hour)}:${pad(at.minute)}`,
        inMinutes: t("newsstand.in.minutes", left),
        inHours: t("newsstand.in.hours", left),
        inHoursMinutes: t("newsstand.in.hoursMinutes", left),
        due: t("newsstand.due"),
      }}
    />
  );
}
