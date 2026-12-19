/** @jsxImportSource preact */
/**
 * The front page. Every piece of text is a plain string; the renderer
 * escapes it. Interface text comes from the string tables in the page's
 * language (#107). The header is the masthead with the edition in its row
 * (`strip.tsx`).
 *
 * The latest front page (`/`) is the mosaic (owner, 2026-12-19;
 * `mosaic.tsx`): the ten tallest waves as tiles, the subscribe form and
 * the earlier editions as two tiles among them, and the waves after them
 * as a list. The tide table is on its own page (`tide-page.tsx`).
 *
 * The same page at `/edition/<slot>` shows that run's edition in the same
 * layout (owner, 2026-12-19): its lead names the edition and its day, its
 * editions tile has the way back to the latest edition, and the list under
 * the tiles holds every other wave of that run. A slot with no edition is
 * a 404. The newsstand is off every page for now (owner, 2026-12-19).
 *
 * With nothing to show (#137, boards 17 to 19), the page says so with the
 * `EmptyState`: before the first scan (with the sunrise of boards 17 and
 * 18), when the site has stopped, and in place of the tiles for an
 * edition with no wave.
 */
import type { Edition, Language, RankRow, SiteMeta } from "@bd/contracts";
import { Band, EmptyState, type IndexRowProps } from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteContext, RouteResult } from "../routes.ts";
import { type Translate, translator } from "../strings/index.ts";
import { categories } from "./categories.tsx";
import { stampDate } from "./dates.ts";
import { siteFooter } from "./footer.tsx";
import { pageLanguages } from "./head.tsx";
import { pageMasthead } from "./masthead.tsx";
import { mosaic, ranking } from "./mosaic.tsx";
import { editionDay, editionPath } from "./newsstand.tsx";
import { reportTiles } from "./reports.tsx";
import { clockOf, localTime, pageStrip } from "./strip.tsx";

/** The model headline in `lang` when there is one, else the source's own headline. */
export function headline(row: Pick<RankRow, "headlines" | "sourceHeadline">, lang: Language) {
  return row.headlines.find((h) => h.lang === lang) ?? row.sourceHeadline;
}

const fixtureNote = (t: Translate) => (
  <p>
    <small>{t("fixture.note")}</small>
  </p>
);

/** The short title in `lang` when there is one, else the headline (`headline`). */
export function shortTitle(row: RankRow, lang: Language) {
  return row.shortTitles.find((h) => h.lang === lang) ?? headline(row, lang);
}

export interface Tiers {
  edition: Edition;
  t: Translate;
  lang: Language;
  /** The site's IANA time zone, for calendar days. */
  timeZone: string;
  href: (row: RankRow) => string;
}

/** The calendar day of `instant` in `timeZone`, as "2026-11-19". */
export function dayIn(instant: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(instant));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** The day before `day` ("2026-11-19" gives "2026-11-18"). */
export function dayBefore(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * The line under a headline, and whether the wave is going out. A null
 * change means there was no wave up 24 hours ago: one that formed today,
 * one that formed yesterday, or an older one that went flat and came back
 * (the pipeline's `baseHeight`), told apart by `formedAt`'s day in the
 * site's time zone. A change is worded as it is shown, rounded: a wave
 * that rounds to 0% is level, not down, and is not set as going out.
 */
export function change(
  row: Pick<RankRow, "change24h">,
  formed: "today" | "yesterday" | "earlier",
  t: Translate,
) {
  if (row.change24h === null) {
    const key = {
      today: "headline.new",
      yesterday: "headline.newYesterday",
      earlier: "headline.again",
    } as const;
    return { delta: t(key[formed]), fading: false };
  }
  const percent = Math.round(row.change24h);
  if (percent < 0) return { delta: t("headline.down", { percent: -percent }), fading: true };
  if (percent > 0) return { delta: t("headline.up", { percent }), fading: false };
  return { delta: t("headline.level"), fading: false };
}

/**
 * One wave as an index row. The change is the 24-hour change rounded, as
 * the headlines word it: "new" for a wave formed today (it was not up 24
 * hours ago), nothing for a level wave, and nothing for a null change on a
 * wave that formed earlier (yesterday, or back after going flat), which the
 * row has no room to tell apart.
 */
export function indexRow(row: RankRow, tiers: Tiers): IndexRowProps {
  const { t, lang, edition, timeZone } = tiers;
  const formedToday = dayIn(row.formedAt, timeZone) === dayIn(edition.startsAt, timeZone);
  const percent = row.change24h === null ? null : Math.round(row.change24h);
  const change =
    percent === null
      ? formedToday
        ? t("index.new")
        : ""
      : percent > 0
        ? t("index.up", { percent })
        : percent < 0
          ? t("index.down", { percent: -percent })
          : "";
  return {
    href: tiers.href(row),
    rank: row.rank,
    title: shortTitle(row, lang),
    height: row.height,
    formedToday,
    change,
  };
}

/** An instant's local clock time in the site's time zone: "15:00". */
const clock = (instant: string, meta: Pick<SiteMeta, "timeZone">) =>
  clockOf(localTime(new Date(instant), meta.timeZone));

/**
 * The front page without an edition (#137, boards 17 and 18): before the
 * first scan, what is missing, when the first scan runs (`nextRunAt`) and
 * the sources to look at meanwhile; after a run, the site has stopped for
 * longer than it keeps editions (#330), so it says when the last scan was
 * (`lastRunAt`) and points to the sources. Never a
 * first scan to come once one has run.
 */
export function noEdition(meta: SiteMeta, lang: Language, t: Translate): VNode {
  if (meta.lastRunAt === null) {
    return (
      <EmptyState
        title={t("empty.title")}
        text={t("empty.first", { time: clock(meta.nextRunAt, meta) })}
        action={{ href: pathIn("/sources", lang, meta), label: t("empty.sources") }}
        sunrise={t("empty.sunrise")}
      />
    );
  }
  return (
    <EmptyState
      title={t("stopped.title")}
      text={t("stopped.text", {
        date: stampDate(meta.lastRunAt, lang, meta.timeZone),
        time: clock(meta.lastRunAt, meta),
      })}
      action={{ href: pathIn("/sources", lang, meta), label: t("empty.sources") }}
    />
  );
}

/**
 * "No summaries" (#90): when this site writes no summaries (no model
 * outside settings, and the last summarize step had no model, or before
 * any, no summarize chain), the front page says so, so a reader does not
 * wait for summaries that will not come. Null when summaries are written.
 */
function noWriterBand(meta: SiteMeta, t: Translate): VNode | null {
  if (meta.summariesEnabled) return null;
  return (
    <Band id="no-writer" name={t("noWriter.name")}>
      <p>{t("noWriter.text")}</p>
    </Band>
  );
}

/** The front page of the run in the path, or of the latest one. */
export async function frontPage(ctx: RouteContext): Promise<RouteResult> {
  const { slot } = ctx.params;
  // Together: each statement is a round trip to D1 on Cloudflare (#514).
  const [edition, meta] = await Promise.all([
    ctx.queries.edition(slot === undefined ? undefined : { slot }),
    ctx.queries.siteMeta(),
  ]);
  if (slot !== undefined && edition === null) return new Response("not found", { status: 404 });
  const t = translator(ctx.lang);
  const day = edition === null ? "" : editionDay(edition.startsAt, meta.timeZone, t);
  const title =
    slot === undefined || edition === null
      ? meta.siteName
      : `${t("newsstand.page", { label: edition.label, day })} · ${meta.siteName}`;
  const languages = pageLanguages(ctx, meta, {
    title,
    description:
      slot === undefined || edition === null
        ? t("meta.front")
        : t("meta.edition", { site: meta.siteName, label: edition.label, day }),
    ...(slot === undefined ? {} : { node: { "@type": "CollectionPage" } }),
  });
  const href = (row: RankRow) => pathIn(`/topic/${row.slug}`, ctx.lang, meta);
  const tiles =
    edition === null
      ? null
      : await mosaic(edition, meta, ctx.lang, t, ctx.queries, href, ctx.answer);
  // The three reports: on the latest front page only.
  const papers =
    edition !== null && edition.slot === meta.lastSlot && edition.ranking.length > 0
      ? await reportTiles(ctx.queries, meta, ctx.lang, t)
      : null;
  // The mosaic's tile shows the subscribe form's answer when it is on the page; the footer's form then rests.
  const { answer: _shown, ...resting } = ctx;
  const footerCtx = tiles !== null && meta.mail.enabled ? resting : ctx;
  const bands =
    edition === null ? (
      <>
        {noEdition(meta, ctx.lang, t)}
        {/* Before the first scan, as board 17's "A model to write summaries"; not on a stopped site. */}
        {meta.lastRunAt === null ? noWriterBand(meta, t) : null}
      </>
    ) : (
      <>
        {edition.ranking.length === 0 ? (
          <EmptyState
            title={t("empty.title")}
            text={t("empty.none", { label: edition.label, time: clock(meta.nextRunAt, meta) })}
          />
        ) : (
          <>
            {tiles}
            {/* The reports, the categories and the ranking block: the latest edition only, as an earlier one has no ranking page. */}
            {edition.slot === meta.lastSlot ? (
              <>
                {papers}
                {categories(edition, meta, ctx.lang, t, href)}
                {ranking(edition, meta, ctx.lang, t, href)}
              </>
            ) : null}
            {ctx.fixtures ? fixtureNote(t) : null}
          </>
        )}
        {noWriterBand(meta, t)}
      </>
    );
  return {
    document: (
      <Document
        lang={ctx.lang}
        skip={t("skip.main")}
        title={title}
        head={languages.head}
        data={languages.data}
      >
        {pageMasthead({
          lang: ctx.lang,
          site: meta,
          here: ctx.url.origin,
          current: "front",
          name: meta.siteName,
          heading: true,
          strip: pageStrip(ctx, meta, edition, languages.menu),
        })}
        <main class="page" id={MAIN_ID} tabIndex={-1}>
          {bands}
        </main>
        {siteFooter(footerCtx, meta)}
      </Document>
    ),
  };
}
