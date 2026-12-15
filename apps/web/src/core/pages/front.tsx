/** @jsxImportSource preact */
/**
 * A bare front page: enough to prove a page renders from the read contracts
 * alone. Every piece of text is a plain string; the renderer escapes it.
 * Interface text comes from the string tables in the page's language (#107).
 * The header is the date strip (#109) above the masthead (#110); the strip
 * holds the language menu and the theme switch, the page's one island
 * (#105), so the masthead has no row of tools of its own. The six tallest
 * waves are the headlines in three tiers (#119, boards 01 and 02), the lead
 * with the echo stack (#114). Beside them, the index (#120) lists the
 * tallest waves, the six included, in the front band's right rail: the
 * first `indexShown` on the latest front page, with a link to the waves
 * page (`waves.tsx`) for the whole ranking (and up to `indexFillRows`
 * rows where the index's column has room, which the browser finds), and every wave on an older
 * edition's page, which that page does not cover. The fading notices are
 * cut the same way (`ebbShown`). The tide table
 * (#121) follows the front band, before the fading notices, then "Were we
 * right?" (#123, `verdicts.tsx`) and the classifieds (#124,
 * `classifieds.tsx`; boards 01 and 02).
 *
 * Since the front page redesign (2026-12) the newsstand (#116,
 * `newsstand.tsx`) no longer opens the page: the newspaper box
 * (`news-box.tsx`) stands at the top of the right rail, above the index,
 * with the edition, the subscribe form and the last few editions, and the
 * whole newsstand closes the page, where the box's "Earlier editions"
 * lands.
 *
 * With nothing to show (#137, boards 17 to 19), the page says so with the
 * `EmptyState`: before the first scan (with the sunrise of boards 17 and
 * 18), when the site has stopped, and in place of the front band for an
 * edition with no wave. On a calm day the
 * "Quiet seas" band stands where the tide table was left out. Board 19
 * draws the fading notices' sunset under it too; the EmptyState README
 * forbids drawing it twice, so the band has none.
 *
 * The same page at `/edition/<slot>` shows that run's edition instead of the
 * latest one; a slot with no edition is a 404.
 */
import type { Edition, Language, RankRow, SiteMeta } from "@bd/contracts";
import {
  Band,
  EmptyState,
  echoStackLayers,
  FadingNotices,
  type FadingNoticesProps,
  Headline,
  type HeadlineLead,
  type HeadlineStory,
  Index,
  type IndexRowProps,
} from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import { INDEX_PHONE_ROWS } from "@bd/ui/tokens";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteContext, RouteResult } from "../routes.ts";
import { type Translate, translator } from "../strings/index.ts";
import { classifiedsBand } from "./classifieds.tsx";
import { sectionFailed } from "./failed.tsx";
import { siteFooter } from "./footer.tsx";
import { pageLanguages } from "./head.tsx";
import { latestChanges } from "./latest-changes.tsx";
import { pageMasthead } from "./masthead.tsx";
import { newsBox } from "./news-box.tsx";
import { newsImage } from "./news-image.ts";
import { editionDay, editionPath, newsstand, readOnce } from "./newsstand.tsx";
import { clockOf, localTime, pageStrip } from "./strip.tsx";
import { tideBand } from "./tide.tsx";
import { stampDate, TRACK_RECORD_PATH, verdictsBand } from "./verdicts.tsx";
import { WAVES_PATH } from "./waves-path.ts";
import { whatItIs } from "./what-it-is.ts";

/** The model headline in `lang` when there is one, else the source's own headline. */
export function headline(row: Pick<RankRow, "headlines" | "sourceHeadline">, lang: Language) {
  return row.headlines.find((h) => h.lang === lang) ?? row.sourceHeadline;
}

/**
 * The fading notices (#122) from the edition's `ebb`: each notice's
 * sentence is the fixed pattern of the string tables, its numbers the
 * data's. Heights are shown whole, as on the ranking; the day a wave formed
 * is the site's calendar day.
 */
export function fadingNotices(
  ebb: Edition["ebb"],
  meta: SiteMeta,
  lang: Language,
  t: Translate,
  /** Show only the first this many, with a link to the waves page for the rest. */
  shown?: number,
): FadingNoticesProps {
  const cut = shown !== undefined && ebb.notices.length > shown;
  const day = new Intl.DateTimeFormat(lang, {
    month: "short",
    day: "numeric",
    timeZone: meta.timeZone,
  });
  return {
    name: t("ebb.name"),
    note: t("ebb.note"),
    sunset: t("ebb.sunset"),
    none: t("ebb.none"),
    ...(ebb.wentFlat24h === 0
      ? {}
      : {
          wentFlat: {
            href: pathIn("/changes?type=went_flat", lang, meta),
            text: t("ebb.wentFlat", { count: ebb.wentFlat24h }),
          },
        }),
    ...(cut
      ? {
          all: {
            href: `${pathIn(WAVES_PATH, lang, meta)}#band-fading`,
            text: t("ebb.all", { count: ebb.notices.length }),
          },
        }
      : {}),
    notices: (cut ? ebb.notices.slice(0, shown) : ebb.notices).map((n) => {
      const h = headline(n, lang);
      const height = Math.round(n.height);
      const drop = n.change24h === null ? 0 : Math.round(-n.change24h);
      const obit = {
        day: day.format(new Date(n.formedAt)),
        peak: Math.round(n.peak.height),
        echoes: n.echoCount,
      };
      return {
        title: { text: h.text, lang: h.lang },
        href: pathIn(`/topic/${n.slug}`, lang, meta),
        text: n.echoCount === 1 ? t("ebb.obit.one", obit) : t("ebb.obit", obit),
        now: drop > 0 ? t("ebb.now", { height, drop }) : t("ebb.now.only", { height }),
        ripple: { height: n.height, label: t("ebb.ripple", { height }) },
      };
    }),
  };
}

const fixtureNote = (t: Translate) => (
  <p>
    <small>{t("fixture.note")}</small>
  </p>
);

/** The short title in `lang` when there is one, else the headline (`headline`). */
function shortTitle(row: RankRow, lang: Language) {
  return row.shortTitles.find((h) => h.lang === lang) ?? headline(row, lang);
}

/** Ranks 2 and 3 are the second tier, 4 to 6 the third; the index lists every rank. */
const SECOND_FROM = 1;
const THIRD_FROM = 3;
const TIERS_TO = 6;

export interface Tiers {
  edition: Edition;
  t: Translate;
  lang: Language;
  /** The site's IANA time zone, for calendar days. */
  timeZone: string;
  href: (row: RankRow) => string;
  /** News images are on (`SiteMeta.newsImages`, ADR 0031): the lead and the second tier get frames. */
  newsImages?: boolean;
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
 * One ranked wave as a headline. Formed today: `formedAt` falls on the
 * edition's day in the site's time zone. Going out: down over 24 hours
 * (`design/system/components/Headline`).
 */
function story(row: RankRow, { edition, t, lang, timeZone, href }: Tiers): HeadlineStory {
  const today = dayIn(edition.startsAt, timeZone);
  const day = dayIn(row.formedAt, timeZone);
  const formed = day === today ? "today" : day === dayBefore(today) ? "yesterday" : "earlier";
  const { delta, fading } = change(row, formed, t);
  return {
    href: href(row),
    title: headline(row, lang),
    height: row.height,
    formedToday: formed === "today",
    fading,
    delta,
    meta: t("headline.meta", { sources: row.sourceCount, echoes: row.echoCount }),
  };
}

function lead(row: RankRow, tiers: Tiers): HeadlineLead {
  const { t, edition } = tiers;
  const s = story(row, tiers);
  return {
    ...s,
    // NOTE: an older edition (`/edition/<slot>`) also says "Tallest wave right
    // now", though its "now" is past. Accepted for now by the owner,
    // 2026-12-02 (#116), and meant to be easy to change: give older editions
    // a string of their own here, in all three languages.
    kicker: t(s.formedToday ? "headline.kicker.formed" : "headline.kicker.tallest"),
    stackLabel: t("echoStack.label", { layers: echoStackLayers(row.height) }),
    trend: row.trend,
    trendLabel: t("headline.trend", { time: edition.label }),
  };
}

/** A story with its news image while news images are on (ADR 0031, section 4); the lead's loads at once. */
function framed<S extends HeadlineStory>(s: S, row: RankRow, tiers: Tiers, eager: boolean): S {
  return tiers.newsImages === true ? { ...s, image: newsImage(row, tiers.t, eager) } : s;
}

function headlines(tiers: Tiers): VNode | null {
  const { ranking } = tiers.edition;
  const top = ranking[0];
  if (top === undefined) return null;
  return (
    <Headline
      lead={framed(lead(top, tiers), top, tiers, true)}
      second={ranking
        .slice(SECOND_FROM, THIRD_FROM)
        .map((r) => framed(story(r, tiers), r, tiers, false))}
      third={ranking.slice(THIRD_FROM, TIERS_TO).map((r) => story(r, tiers))}
      note={tiers.t("headline.key")}
      column
    />
  );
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

/**
 * The index. With `all`, the first `all.shown` rows and, when the ranking
 * is longer, the link to the waves page; without, every row.
 */
function index(tiers: Tiers, all?: { shown: number; upTo: number; href: string }): VNode {
  const { t, edition } = tiers;
  const cut = all !== undefined && edition.ranking.length > all.shown;
  // The rows past `shown`, up to `upTo`, are spare: the browser shows them where the column has room.
  const rows = cut ? edition.ranking.slice(0, Math.max(all.shown, all.upTo)) : edition.ranking;
  const spare = cut && rows.length > all.shown;
  return (
    <Index
      id="index"
      name={t("index.name")}
      order={t("index.order")}
      rows={rows.map((r) => indexRow(r, tiers))}
      note={t("index.key")}
      showAll={t("index.showAll", { count: edition.ranking.length })}
      showFewer={t("index.showFewer", { count: INDEX_PHONE_ROWS })}
      {...(cut
        ? { all: { href: all.href, text: t("index.all", { count: edition.ranking.length }) } }
        : {})}
      {...(spare ? { first: all.shown } : {})}
    />
  );
}

/** An instant's local clock time in the site's time zone: "15:00". */
const clock = (instant: string, meta: Pick<SiteMeta, "timeZone">) =>
  clockOf(localTime(new Date(instant), meta.timeZone));

/**
 * The front page without an edition (#137, boards 17 and 18): before the
 * first scan, what is missing, when the first scan runs (`nextRunAt`) and
 * the sources to look at meanwhile; after a run, the site has stopped for
 * longer than it keeps editions (#330), so it says when the last scan was
 * (`lastRunAt`) and points to the track record, which still reads. Never a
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
      action={{ href: pathIn(TRACK_RECORD_PATH, lang, meta), label: t("verdicts.link") }}
    />
  );
}

/**
 * "Quiet seas" (#137, board 19): on a calm day with a wave or two up, the
 * tide table is left out (`tideMinWaves`), and this band says so in its
 * place, so the page has no gap and no silent omission. Null on any other
 * day, and when the tide table shows.
 */
function quietBand(edition: Edition, meta: SiteMeta, t: Translate): VNode | null {
  const count = edition.ranking.length;
  if (count === 0 || edition.seaState !== "calm") return null;
  const min = meta.tideMinWaves;
  return (
    <Band id="quiet" name={t("quiet.name")}>
      <p>{count === 1 ? t("quiet.one", { min }) : t("quiet.other", { count, min })}</p>
    </Band>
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

/**
 * A section built from its own read; when that read fails, the section is
 * replaced in its place by what is missing and what to do (#138), and the
 * rest of the page renders.
 */
async function section(
  name: "newsstand" | "classifieds" | "verdicts",
  t: Translate,
  build: () => Promise<VNode | null>,
): Promise<VNode | null> {
  try {
    return await build();
  } catch (error) {
    console.error(`the front page's ${name} did not load`, error);
    return sectionFailed(name, t);
  }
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
  const tiers = (e: Edition): Tiers => ({
    edition: e,
    t,
    lang: ctx.lang,
    timeZone: meta.timeZone,
    href,
    newsImages: meta.newsImages,
  });
  // The box and the stand read the same lists of runs: each list is read once.
  const lists = readOnce(ctx.queries);
  const top = edition?.ranking[0];
  // The sections each read on their own, so they read together (#514).
  const [verdicts, classifieds, stand, box, latest] =
    edition === null
      ? [null, null, null, null, null]
      : await Promise.all([
          section("verdicts", t, () =>
            verdictsBand(edition, meta, ctx.lang, t, () => ctx.queries.trackRecord()),
          ),
          section("classifieds", t, () =>
            classifiedsBand(
              edition,
              meta,
              ctx.lang,
              t,
              {
                echoes: () => ctx.queries.echoes({ limit: 1 }),
                sources: () => ctx.queries.sources(),
              },
              ctx.fixtures ? fixtureNote(t) : null,
            ),
          ),
          section("newsstand", t, () =>
            newsstand(edition, meta, ctx.lang, t, lists, {
              path: slot === undefined ? "/" : editionPath(slot),
              day: ctx.url.searchParams.get("day"),
            }),
          ),
          // The box stands in the front band, so only with a wave up. When its
          // read fails it is left out: the newsstand, which shares the read,
          // says what is missing (#138).
          top === undefined
            ? null
            : newsBox(edition, headline(top, ctx.lang), meta, ctx.lang, t, lists, ctx.answer).catch(
                (error: unknown) => {
                  console.error("the front page's newspaper box did not load", error);
                  return null;
                },
              ),
          // "Just changed", under the box: the latest front page only, and
          // only in the front band. Left out when its read fails: the
          // Changes page is a link away in the masthead.
          slot !== undefined || top === undefined
            ? null
            : latestChanges(meta, ctx.lang, t, ctx.queries).catch((error: unknown) => {
                console.error("the front page's latest changes did not load", error);
                return null;
              }),
        ]);
  // The box shows the subscribe form's answer when it is on the page; the footer's form then rests.
  const { answer: _shown, ...resting } = ctx;
  const footerCtx = box !== null && meta.mail.enabled ? resting : ctx;
  const tide =
    edition === null
      ? null
      : tideBand(edition, meta, ctx.lang, t, (row) => headline(row, ctx.lang), ctx.url);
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
          <Band
            id="front"
            name={t("front.name")}
            aside={
              <>
                {box}
                {latest}
              </>
            }
            start={index(
              tiers(edition),
              // An older edition lists every wave: the waves page shows the latest only.
              slot === undefined
                ? {
                    shown: meta.indexShown,
                    upTo: meta.indexFillRows,
                    href: pathIn(WAVES_PATH, ctx.lang, meta),
                  }
                : undefined,
            )}
          >
            <p>
              {t("front.edition", {
                label: edition.label,
                sea: t(`sea.${edition.seaState}`),
                waves: edition.waveCount,
                formed: edition.formedToday,
              })}
            </p>
            {headlines(tiers(edition))}
          </Band>
        )}
        {noWriterBand(meta, t)}
        {tide ?? quietBand(edition, meta, t)}
        <FadingNotices
          {...fadingNotices(
            edition.ebb,
            meta,
            ctx.lang,
            t,
            slot === undefined ? meta.ebbShown : undefined,
          )}
        />
        {verdicts}
        {classifieds}
        {stand}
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
          tagline: whatItIs(meta, t),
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
