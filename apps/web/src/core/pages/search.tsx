/** @jsxImportSource preact */
/**
 * The search page (#142, boards 26 to 28): `/search?q=…`, the query in the
 * URL so a result page can be shared. The search box is the page's header;
 * the results are three bands, Waves, Echoes and Sources, each in the read
 * contract's order (waves that are up first, tallest on top, then flat
 * ones; echoes of the last 14 days, newest first), with the matched words
 * marked from the contract's ranges. `&in=waves|echoes|sources` shows one
 * section; the filters carry each section's count.
 *
 * Every search is a page load (a GET form, no island). The new count reaches
 * a screen reader through the page's title, which says it first; the
 * sentence under the box says it too, in a status. ADR 0020 lists this
 * criterion under its risks (results that update without a load would need
 * an island); this page reads it as "announced on each page load", which the
 * owner is to confirm.
 *
 * A wave's title is its headline in the page's language, else its first
 * source's own headline. A headline match is marked only on the text it was
 * found in: the query layer searches the model's headlines, or the source's
 * headline when the wave has none.
 */
import type { Language, ReadQueries, SearchResult, SiteMeta, SourceGroup } from "@bd/contracts";
import {
  kindOf,
  type MarkedText,
  SearchBox,
  type SearchBoxProps,
  type SearchEchoRow,
  SearchNone,
  SearchResults,
  type SearchSection,
  type SearchSourceRow,
  type SearchWaveRow,
} from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import { SEARCH_ECHOES_FIRST } from "@bd/ui/tokens";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteContext } from "../routes.ts";
import { type Translate, translator } from "../strings/index.ts";
import { ECHOES_PATH } from "./classifieds.tsx";
import { webUrl } from "./clippings.tsx";
import { siteFooter } from "./footer.tsx";
import { headline } from "./front.tsx";
import { pageLanguages } from "./head.tsx";
import { pageMasthead } from "./masthead.tsx";
import { pageStrip } from "./strip.tsx";
import { localClock } from "./tide.tsx";
import { stampDate } from "./verdicts.tsx";

export const SEARCH_PATH = "/search";

/** The sections, in the page's order; each is also a filter (`&in=`). */
export const SEARCH_SECTIONS = ["waves", "echoes", "sources"] as const;
export type SearchSectionId = (typeof SEARCH_SECTIONS)[number];

type Wave = SearchResult["waves"][number];
type Echo = SearchResult["echoes"][number];
type Source = SearchResult["sources"][number];
type Match = Wave["matches"][number];

/** The section `&in=` asks for, or null for every section (an unknown value too). */
export function sectionOf(url: URL): SearchSectionId | null {
  const wanted = url.searchParams.get("in");
  return SEARCH_SECTIONS.find((s) => s === wanted) ?? null;
}

/** The ranges of `field` matches in `lang`. */
const rangesOf = (matches: readonly Match[], field: Match["field"], lang: string) =>
  matches
    .filter((m) => m.field === field && m.lang === lang)
    .map(({ start, end }) => ({ start, end }));

/**
 * A wave's title and its marks. A model headline in `lang` carries the
 * headline matches in `lang`; the source's own headline carries them only
 * when the wave has no headline at all, since only then was it searched.
 */
export function waveTitle(
  wave: Pick<Wave, "headlines" | "sourceHeadline" | "matches">,
  lang: Language,
): MarkedText {
  const title = headline(wave, lang);
  const searched = wave.headlines.length === 0 || title !== wave.sourceHeadline;
  return {
    text: title.text,
    lang: title.lang,
    marks: searched ? rangesOf(wave.matches, "headline", title.lang) : [],
  };
}

/** The search page's address with this query and section. */
export function searchHref(
  query: string,
  section: SearchSectionId | null,
  lang: Language,
  meta: Pick<SiteMeta, "languages" | "defaultLanguage">,
): string {
  const params = new URLSearchParams({ q: query });
  if (section !== null) params.set("in", section);
  return `${pathIn(SEARCH_PATH, lang, meta)}?${params}`;
}

/** Whether two instants fall on the same day in `timeZone`. */
const sameDay = (a: string, b: string, timeZone: string) => {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone });
  return day.format(Date.parse(a)) === day.format(Date.parse(b));
};

/** "3 waves, 31 echoes and 1 source". */
export function countList(counts: SearchResult["counts"], t: Translate): string {
  const n = (key: "waves" | "echoes" | "sources") =>
    t(counts[key] === 1 ? `search.count.${key}.one` : `search.count.${key}.other`, {
      count: counts[key],
    });
  return t("search.list", { waves: n("waves"), echoes: n("echoes"), sources: n("sources") });
}

interface RowContext {
  lang: Language;
  t: Translate;
  timeZone: string;
  /** The latest scan, the day "today" means; null before the first. */
  now: string | null;
  meta: Pick<SiteMeta, "languages" | "defaultLanguage">;
}

export function waveRow(wave: Wave, c: RowContext): SearchWaveRow {
  const { t, lang, timeZone } = c;
  const href = pathIn(`/topic/${wave.slug}`, lang, c.meta);
  const title = waveTitle(wave, lang);
  if (wave.state === "flat" && wave.wentFlatAt !== null) {
    const sentences = [
      t("search.wave.flat", {
        date: stampDate(wave.wentFlatAt, lang, timeZone),
        peak: Math.round(wave.peakHeight),
      }),
      ...(wave.dueAt === null
        ? []
        : [t("search.wave.due", { date: stampDate(wave.dueAt, lang, timeZone) })]),
    ];
    return {
      kind: "wave",
      href,
      title,
      meta: sentences.join(lang === "en" ? " " : ""),
      state: "flat",
      tag: t("search.wave.tag"),
    };
  }
  const today = c.now !== null && sameDay(wave.formedAt, c.now, timeZone);
  const formed = today
    ? t("search.wave.today", { time: localClock(wave.formedAt, timeZone).at })
    : t("search.wave.up", { date: stampDate(wave.formedAt, lang, timeZone) });
  const counts = t("headline.meta", { sources: wave.sourceCount, echoes: wave.echoCount });
  return {
    kind: "wave",
    href,
    title,
    meta: [formed, counts].join(lang === "en" ? " " : ""),
    state: "up",
    height: wave.height,
    formedToday: today,
  };
}

/** An instant's time, with its day when that is not the latest scan's. */
function moment(at: string, c: RowContext): { time: string; day: string | null } {
  const time = localClock(at, c.timeZone).at;
  const today = c.now !== null && sameDay(at, c.now, c.timeZone);
  return { time, day: today ? null : stampDate(at, c.lang, c.timeZone) };
}

/** "Today, 13:40", or "Nov 12, 13:40" for another day. */
function when(at: string, c: RowContext): string {
  const { time, day } = moment(at, c);
  return day === null ? c.t("search.today", { time }) : c.t("search.day", { day, time });
}

/** "Last scanned at 14:00.", or with the day when it was not today. */
function scanText(at: string, c: RowContext): string {
  const { time, day } = moment(at, c);
  return day === null
    ? c.t("search.source.today", { time })
    : c.t("search.source.day", { day, time });
}

export function echoRow(echo: Echo, groups: readonly SourceGroup[], c: RowContext): SearchEchoRow {
  const group = groups.find((g) => g.id === echo.groupId);
  const at = when(echo.firstSeenAt, c);
  const wave = echo.wave?.shortTitles.find((s) => s.lang === c.lang);
  const meta =
    echo.wave === null
      ? c.t("search.echo.alone", { when: at })
      : wave === undefined
        ? c.t("search.echo.wave", { when: at })
        : c.t("search.echo.part", { when: at, wave: wave.text });
  const href = webUrl(echo.url);
  return {
    kind: "echo",
    ...(href === undefined ? {} : { href }),
    source: { name: echo.groupName, kind: kindOf(group?.category ?? "press") },
    title: {
      text: echo.title.text,
      lang: echo.title.lang,
      marks: rangesOf(echo.matches, "title", echo.title.lang),
    },
    meta,
  };
}

export function sourceRow(source: Source, c: RowContext): SearchSourceRow {
  const text =
    source.description.find((d) => d.lang === c.lang) ??
    (source.description[0] as Source["description"][number]);
  const scanned = source.status.lastScanAt;
  const echoes = c.t(
    source.echoesToday === 1 ? "search.source.echoes.one" : "search.source.echoes.other",
    { count: source.echoesToday },
  );
  const meta =
    scanned === null
      ? c.t("search.source.never")
      : [scanText(scanned, c), echoes].join(c.lang === "en" ? " " : "");
  return {
    kind: "source",
    href: pathIn(`/sources/${source.id}`, c.lang, c.meta),
    name: { text: source.name, marks: rangesOf(source.matches, "name", "und") },
    sourceKind: kindOf(source.category),
    text: { ...text, marks: rangesOf(source.matches, "description", text.lang) },
    meta,
  };
}

/** The bands to show: every section with a row, or the one asked for even when empty. */
export function sections(
  result: SearchResult,
  only: SearchSectionId | null,
  groups: readonly SourceGroup[],
  c: RowContext,
): SearchSection[] {
  const { t } = c;
  const echoes = only === null ? result.echoes.slice(0, SEARCH_ECHOES_FIRST) : result.echoes;
  const hidden = result.echoes.length - echoes.length;
  const all: Record<SearchSectionId, SearchSection> = {
    waves: {
      id: "waves",
      name: t("search.waves.name"),
      note: t("search.waves.note"),
      empty: t("search.waves.empty"),
      rows: result.waves.map((w) => waveRow(w, c)),
    },
    echoes: {
      id: "echoes",
      name: t("search.echoes.name"),
      note: t("search.echoes.note"),
      empty: t("search.echoes.empty"),
      rows: echoes.map((e) => echoRow(e, groups, c)),
      ...(hidden > 0
        ? {
            more: {
              href: searchHref(result.query, "echoes", c.lang, c.meta),
              text: t(hidden === 1 ? "search.more.one" : "search.more.other", { count: hidden }),
            },
          }
        : {}),
      ...(only === "echoes" && result.counts.echoes > result.echoes.length
        ? {
            after: t("search.after", {
              shown: result.echoes.length,
              count: result.counts.echoes,
            }),
          }
        : {}),
    },
    sources: {
      id: "sources",
      name: t("search.sources.name"),
      note: t("search.sources.note"),
      empty: t("search.sources.empty"),
      rows: result.sources.map((s) => sourceRow(s, c)),
    },
  };
  if (only !== null) return [all[only]];
  return SEARCH_SECTIONS.map((id) => all[id]).filter((s) => s.rows.length > 0);
}

const nothing = (r: SearchResult) =>
  r.counts.waves === 0 && r.counts.echoes === 0 && r.counts.sources === 0;

/** What the page holds under the box, and the first part of its title. */
async function results(
  q: ReadQueries,
  query: string,
  only: SearchSectionId | null,
  meta: SiteMeta,
  waveCount: number,
  c: RowContext,
): Promise<{ box: Pick<SearchBoxProps, "summary" | "filters">; body: VNode; title: string }> {
  const { t, lang } = c;
  const result = await q.search(query);
  if (nothing(result)) {
    const { total } = await q.echoes({ limit: 1 });
    const title = t("search.none.title", { query });
    const front =
      waveCount === 0
        ? t("search.none.front.zero")
        : t(waveCount === 1 ? "search.none.front.one" : "search.none.front.other", {
            count: waveCount,
          });
    const echoes =
      total === 0
        ? t("search.none.echoes.zero")
        : t(total === 1 ? "search.none.echoes.one" : "search.none.echoes.other", {
            count: total,
          });
    return {
      box: {},
      title,
      body: (
        <SearchNone
          title={title}
          text={t("search.none.text")}
          primary={{ href: pathIn("/", lang, meta), text: front }}
          secondary={{ href: pathIn(ECHOES_PATH, lang, meta), text: echoes }}
        />
      ),
    };
  }
  const list = countList(result.counts, t);
  const filter = (section: SearchSectionId | null, label: string) => ({
    href: searchHref(query, section, lang, meta),
    label,
    current: section === only,
  });
  const { groups } = await q.sources();
  return {
    title: t("search.title", { list, query }),
    box: {
      summary: [t("search.found", { list, query }), t("search.exact")].join(
        lang === "en" ? " " : "",
      ),
      filters: {
        label: t("search.filter"),
        items: [
          filter(null, t("search.filter.all")),
          ...SEARCH_SECTIONS.map((s) =>
            filter(s, t(`search.filter.${s}`, { count: result.counts[s] })),
          ),
        ],
      },
    },
    body: <SearchResults sections={sections(result, only, groups, c)} />,
  };
}

export async function searchPage(ctx: RouteContext): Promise<{ document: VNode }> {
  const [meta, edition] = await Promise.all([ctx.queries.siteMeta(), ctx.queries.edition()]);
  const t = translator(ctx.lang);
  const query = ctx.url.searchParams.get("q") ?? "";
  const only = sectionOf(ctx.url);
  const c: RowContext = {
    lang: ctx.lang,
    t,
    timeZone: meta.timeZone,
    now: meta.lastRunAt,
    meta,
  };
  const found =
    query.trim() === ""
      ? null
      : await results(ctx.queries, query, only, meta, edition?.waveCount ?? 0, c);
  const name = t("search.name");
  const title = [...(found === null ? [] : [found.title]), name, meta.siteName].join(" · ");
  const languages = pageLanguages(ctx, meta, {
    title,
    description: t("meta.search", { site: meta.siteName }),
    node: { "@type": "SearchResultsPage" },
    index: false,
  });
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
          current: null,
          name: meta.siteName,
          strip: pageStrip(ctx, meta, edition, languages.menu),
        })}
        <main class="page" id={MAIN_ID} tabIndex={-1}>
          <SearchBox
            action={pathIn(SEARCH_PATH, ctx.lang, meta)}
            label={t("search.label")}
            query={query}
            button={name}
            {...(found?.box ?? {})}
          />
          {found?.body}
        </main>
        {siteFooter(ctx, meta)}
      </Document>
    ),
  };
}
