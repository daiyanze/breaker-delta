/** @jsxImportSource preact */
/**
 * The latest front page's mosaic (owner, 2026-12-19, design "B2"; `Mosaic`
 * in `@bd/ui`): the edition's ten tallest waves as tiles, the subscribe
 * form and the earlier editions as two tiles among them, and the waves
 * after them as a list. Every figure is the edition's own (`RankRow`): a
 * tile's ground follows `formedAt` and `change24h`, nothing is decided
 * here. The form is the footer's, with the tile's own heading and Breaker
 * carrying the letter; it shows the answer to a post (#81), and the
 * footer's form then rests.
 */
import type { Edition, Language, RankRow, ReadQueries, SiteMeta } from "@bd/contracts";
import {
  MOSAIC_TILES,
  Mosaic,
  type MosaicEditions,
  type MosaicStory,
  type MosaicTone,
  Ranking,
} from "@bd/ui/patterns";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { Translate } from "../strings/index.ts";
import { type FooterAnswer, subscribeForm } from "./footer.tsx";
import { dayIn, headline, shortTitle } from "./front.tsx";
import { editionDay, lastRuns, nextEdition, paperOf } from "./newsstand.tsx";
import { WAVES_PATH } from "./waves-path.ts";

/** The subscribe tile's field. */
export const MOSAIC_FIELD = "mosaic-email";
/** Earlier editions the editions tile names. */
export const MOSAIC_PAPERS = 3;

interface Told {
  tone: MosaicTone;
  /** The rounded 24-hour change; null for a wave that was not up 24 hours ago. */
  percent: number | null;
}

/** Formed today (in the site's time zone): new. Down over 24 hours, as shown rounded: fading. */
function told(row: RankRow, edition: Edition, timeZone: string): Told {
  const percent = row.change24h === null ? null : Math.round(row.change24h);
  if (dayIn(row.formedAt, timeZone) === dayIn(edition.startsAt, timeZone)) {
    return { tone: "new", percent };
  }
  return { tone: percent !== null && percent < 0 ? "fading" : "up", percent };
}

function delta({ tone, percent }: Told, t: Translate): string {
  if (tone === "new") return t("mosaic.new");
  if (percent === null || percent === 0) return "";
  return percent > 0 ? t("mosaic.up", { percent }) : t("mosaic.down", { percent: -percent });
}

function heightLabel({ tone, percent }: Told, t: Translate): string {
  if (tone === "new") return t("mosaic.height.new");
  if (percent === null || percent === 0) return t("mosaic.height");
  return percent > 0
    ? t("mosaic.height.up", { percent })
    : t("mosaic.height.down", { percent: -percent });
}

/** The tile's earlier editions; undefined when there is none, or the list cannot be read. */
async function editions(
  edition: Edition,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
  queries: Pick<ReadQueries, "editionList">,
): Promise<MosaicEditions | undefined> {
  // One more than the tile names: the page's own edition is left out.
  const runs = await lastRuns(queries, MOSAIC_PAPERS + 1);
  const newest = runs.at(-1);
  if (newest === undefined) return undefined;
  const papers = runs
    .filter((run) => run.slot !== edition.slot)
    .slice(-MOSAIC_PAPERS)
    .reverse()
    .map((run) => paperOf(run, newest, edition.slot, meta, lang, t))
    .map((paper) => ({ href: paper.href, time: paper.time, label: paper.label }));
  if (papers.length === 0) return undefined;
  return {
    title: t("mosaic.editions"),
    papers,
    next: nextEdition(meta, t),
    // On an earlier edition's page: the way back to the latest one.
    ...(edition.slot === meta.lastSlot
      ? {}
      : { all: { href: pathIn("/", lang, meta), text: t("newsstand.back") } }),
  };
}

export async function mosaic(
  edition: Edition,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
  queries: Pick<ReadQueries, "editionList">,
  href: (row: RankRow) => string,
  answer?: FooterAnswer,
): Promise<VNode | null> {
  const [top, ...rest] = edition.ranking;
  if (top === undefined) return null;
  const story = (row: RankRow): MosaicStory => {
    const is = told(row, edition, meta.timeZone);
    return {
      href: href(row),
      title: headline(row, lang),
      height: row.height,
      tone: is.tone,
      delta: delta(is, t),
      meta: t("mosaic.meta", { sources: row.sourceCount, echoes: row.echoCount }),
    };
  };
  const form = subscribeForm(lang, meta);
  const papers = await editions(edition, meta, lang, t, queries).catch((error: unknown) => {
    console.error("the front page's editions tile did not load", error);
    return undefined;
  });
  const latest = edition.slot === meta.lastSlot;
  // After the tiles: up to the rows the index setting allows, by rank. An
  // earlier edition has no ranking page, so its list holds every other wave.
  const shown = latest
    ? Math.max(meta.indexShown, meta.indexFillRows, MOSAIC_TILES)
    : edition.ranking.length;
  const after = edition.ranking.slice(MOSAIC_TILES, shown);
  return (
    <Mosaic
      name={t("front.name")}
      lead={{
        ...story(top),
        flag: t("mosaic.flag"),
        kicker: latest
          ? t("mosaic.kicker", { label: edition.label })
          : t("mosaic.kicker.past", {
              label: edition.label,
              day: editionDay(edition.startsAt, meta.timeZone, t),
            }),
        heightLabel: heightLabel(told(top, edition, meta.timeZone), t),
      }}
      stories={rest.slice(0, MOSAIC_TILES - 1).map(story)}
      {...(form === undefined
        ? {}
        : {
            subscribe: {
              ...form,
              id: MOSAIC_FIELD,
              label: t("mosaic.subscribe"),
              art: t("newsbox.art"),
              ...(answer === undefined ? {} : answer),
            },
          })}
      {...(papers === undefined ? {} : { editions: papers })}
      {...(after.length === 0
        ? {}
        : {
            more: {
              title: t("mosaic.more"),
              note: t("mosaic.more.note", {
                from: MOSAIC_TILES + 1,
                to: MOSAIC_TILES + after.length,
                count: edition.ranking.length,
              }),
              rows: after.map((row) => {
                const { meta: _meta, ...s } = story(row);
                return { ...s, title: shortTitle(row, lang) };
              }),
            },
          })}
    />
  );
}

/** Rows the front page's ranking block shows. */
export const RANKING_ROWS = 10;

/**
 * The latest front page's ranking block (owner, 2026-12-20; `Ranking` in
 * `@bd/ui`): the edition's tallest waves by rank, each bar the wave's
 * height against the tallest's. The order and the heights are the
 * edition's own; null with no wave.
 */
export function ranking(
  edition: Edition,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
  href: (row: RankRow) => string,
): VNode | null {
  const rows = edition.ranking.slice(0, RANKING_ROWS);
  const top = rows[0];
  if (top === undefined) return null;
  const count = edition.ranking.length;
  return (
    <Ranking
      title={t("ranking.title")}
      note={
        count > rows.length
          ? t("ranking.note.top", { shown: rows.length, count })
          : t(count === 1 ? "ranking.note.one" : "ranking.note.all", { count })
      }
      rows={rows.map((row) => ({
        href: href(row),
        title: shortTitle(row, lang),
        height: row.height,
        isNew: told(row, edition, meta.timeZone).tone === "new",
        share: top.height > 0 ? Math.round((row.height / top.height) * 100) : 0,
      }))}
      all={{ href: pathIn(WAVES_PATH, lang, meta), text: t("mosaic.more.all") }}
    />
  );
}
