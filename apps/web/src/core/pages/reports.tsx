/** @jsxImportSource preact */
/**
 * The daily, weekly and monthly reports (owner, 2026-12-20, "先出规则汇总
 * 版"): what code compiles from the runs' records, with no model text.
 * The read contracts' `report` gives each period's waves by their peak;
 * this file only writes them out.
 *
 * `/reports` shows the three current reports as tiles (the front page's
 * block). `/reports/<kind>` is that kind's report of the latest run's
 * period, `/reports/<kind>/<period>` one period's: a day, a week's Monday
 * or a month. A kind or a period that is none, and a period with no wave,
 * is not found.
 */
import {
  type Language,
  type ReadQueries,
  type Report,
  type ReportKind,
  ReportKindSchema,
  ReportPeriodSchema,
  type SiteMeta,
} from "@bd/contracts";
import { EmptyState, PageHero, Ranking, REPORT_LINES, Reports } from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteContext, RouteResult } from "../routes.ts";
import { type Translate, translator } from "../strings/index.ts";
import { siteFooter } from "./footer.tsx";
import { pageLanguages } from "./head.tsx";
import { pageMasthead } from "./masthead.tsx";
import { REPORTS_PATH, reportPath } from "./reports-path.ts";
import { pageStrip } from "./strip.tsx";
import { topicPath } from "./topic.tsx";

export { REPORTS_PATH, reportPath };

const KINDS = ReportKindSchema.options;
const DAY_MS = 86_400_000;

/** A calendar day at noon UTC: a date to format with no time zone in play. */
const noon = (day: string) => Date.parse(`${day}T12:00:00Z`);
const format = (lang: Language, options: Intl.DateTimeFormatOptions, ms: number) =>
  new Intl.DateTimeFormat(lang, { ...options, timeZone: "UTC" }).format(ms);

/** A period as the page's language writes it: "Thu, Nov 19", "Nov 16 to Nov 22", "November 2026". */
export function periodLabel(
  kind: ReportKind,
  period: string,
  lang: Language,
  t: Translate,
): string {
  if (kind === "monthly")
    return format(lang, { year: "numeric", month: "long" }, noon(`${period}-01`));
  const day: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
  if (kind === "daily") return format(lang, { ...day, weekday: "short" }, noon(period));
  return t("reports.week", {
    first: format(lang, day, noon(period)),
    last: format(lang, day, noon(period) + 6 * DAY_MS),
  });
}

const NAME = {
  daily: "reports.name.daily",
  weekly: "reports.name.weekly",
  monthly: "reports.name.monthly",
} as const;
const ACTION = {
  daily: "reports.action.daily",
  weekly: "reports.action.weekly",
  monthly: "reports.action.monthly",
} as const;

/** One line of figures: how many waves were up in the period, and how many formed in it. */
function figures(report: Report, period: string, t: Translate): string {
  return t(report.complete ? "reports.figures" : "reports.figures.open", {
    period,
    count: report.waveCount,
    formed: report.formedCount,
  });
}

/** A wave's title in the page's language: its short title, its headline, else its source's own. */
function titleOf(wave: Report["waves"][number], lang: Language): { text: string; lang: string } {
  return (
    wave.shortTitles.find((h) => h.lang === lang) ??
    wave.headlines.find((h) => h.lang === lang) ??
    wave.sourceHeadline
  );
}

/** The current report of each kind; a kind with none is left out. */
async function current(queries: Pick<ReadQueries, "report">): Promise<Report[]> {
  const reports = await Promise.all(
    KINDS.map((kind) => queries.report({ kind, limit: REPORT_LINES + 1 })),
  );
  return reports.flatMap((r) => (r === null ? [] : [r]));
}

/**
 * The three current reports as tiles: the front page's block and the
 * reports page's. Null when no report has a wave, or when they cannot be
 * read: the front page stands without them.
 */
export async function reportTiles(
  queries: Pick<ReadQueries, "report">,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
): Promise<VNode | null> {
  const reports = await current(queries).catch((error: unknown) => {
    console.error("the reports block did not load", error);
    return [];
  });
  if (reports.length === 0) return null;
  return (
    <Reports
      title={t("reports.title")}
      note={t("reports.note")}
      tiles={reports.map((report) => ({
        kind: report.kind,
        name: t(NAME[report.kind]),
        period: periodLabel(report.kind, report.period, lang, t),
        figures: t(report.complete ? "reports.tile.figures" : "reports.tile.figures.open", {
          count: report.waveCount,
          formed: report.formedCount,
        }),
        href: pathIn(reportPath(report.kind, report.period), lang, meta),
        action: t(ACTION[report.kind]),
        waves: report.waves.map((wave) => ({
          title: titleOf(wave, lang),
          height: wave.peak,
          isNew: wave.formed,
        })),
      }))}
    />
  );
}

const notFound = () => new Response("not found", { status: 404 });

/** `/reports`: the three current reports. */
export async function reportsPage(ctx: RouteContext): Promise<RouteResult> {
  const [meta, edition] = await Promise.all([ctx.queries.siteMeta(), ctx.queries.edition()]);
  const t = translator(ctx.lang);
  const title = `${t("reports.title")} · ${meta.siteName}`;
  const languages = pageLanguages(ctx, meta, {
    title,
    description: t("meta.reports", { site: meta.siteName }),
    node: { "@type": "CollectionPage" },
  });
  const tiles = await reportTiles(ctx.queries, meta, ctx.lang, t);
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
          current: "reports",
          name: meta.siteName,
          strip: pageStrip(ctx, meta, edition, languages.menu),
        })}
        <main class="page" id={MAIN_ID} tabIndex={-1}>
          <PageHero title={t("reports.page.title")} text={t("reports.page.text")} />
          {tiles ?? <EmptyState title={t("empty.title")} text={t("reports.none")} />}
        </main>
        {siteFooter(ctx, meta)}
      </Document>
    ),
  };
}

/** `/reports/<kind>` and `/reports/<kind>/<period>`: one report. */
export async function reportPage(ctx: RouteContext): Promise<RouteResult> {
  const kind = ReportKindSchema.safeParse(ctx.params.kind);
  const asked = ctx.params.period;
  if (!kind.success) return notFound();
  if (asked !== undefined && !ReportPeriodSchema.safeParse(asked).success) return notFound();
  const meta = await ctx.queries.siteMeta();
  const [edition, report] = await Promise.all([
    ctx.queries.edition(),
    ctx.queries.report({
      kind: kind.data,
      ...(asked === undefined ? {} : { period: asked }),
      limit: Math.max(meta.indexShown, 1),
    }),
  ]);
  if (report === null) return notFound();
  const t = translator(ctx.lang);
  const at = (period?: string, of: ReportKind = report.kind) =>
    pathIn(reportPath(of, period), ctx.lang, meta);
  const name = t(NAME[report.kind]);
  const period = periodLabel(report.kind, report.period, ctx.lang, t);
  const heading = t("reports.heading", { name });
  // The address with no period is the latest report's: named so, as its content moves on.
  const title =
    asked === undefined
      ? `${t("reports.latest", { name })} · ${meta.siteName}`
      : `${name}, ${period} · ${meta.siteName}`;
  const languages = pageLanguages(ctx, meta, {
    title,
    description:
      asked === undefined
        ? t("meta.report.latest", { site: meta.siteName, name })
        : t("meta.report", { site: meta.siteName, name, period }),
    node: { "@type": "CollectionPage" },
  });
  const top = report.waves[0]?.peak ?? 0;
  const link = (key: "reports.earlier" | "reports.later", to: string | null) =>
    to === null
      ? []
      : [{ href: at(to), text: t(key, { period: periodLabel(report.kind, to, ctx.lang, t) }) }];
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
          current: "reports",
          name: meta.siteName,
          strip: pageStrip(ctx, meta, edition, languages.menu),
        })}
        <main class="page" id={MAIN_ID} tabIndex={-1}>
          <PageHero
            title={heading}
            text={`${figures(report, period, t)} ${t("reports.rule")}`}
            filters={{
              label: t("reports.kinds"),
              items: KINDS.map((k) => ({
                // The page's own kind keeps its period; another kind shows its latest.
                href: k === report.kind ? at(report.period) : at(undefined, k),
                label: t(NAME[k]),
                current: k === report.kind,
              })),
            }}
          />
          <Ranking
            title={t("reports.waves")}
            note={
              report.waveCount > report.waves.length
                ? t("reports.waves.top", { shown: report.waves.length, count: report.waveCount })
                : t(report.waveCount === 1 ? "reports.waves.one" : "reports.waves.all", {
                    count: report.waveCount,
                  })
            }
            rows={report.waves.map((wave) => ({
              href: pathIn(topicPath(wave.slug), ctx.lang, meta),
              title: titleOf(wave, ctx.lang),
              height: wave.peak,
              isNew: wave.formed,
              share: top > 0 ? Math.round((wave.peak / top) * 100) : 0,
            }))}
            links={[
              ...link("reports.earlier", report.earlier),
              ...link("reports.later", report.later),
            ]}
          />
        </main>
        {siteFooter(ctx, meta)}
      </Document>
    ),
  };
}
