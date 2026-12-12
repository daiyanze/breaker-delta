/** @jsxImportSource preact */
/**
 * The archive before 1.0 (ADR 0029, item 9): the old editions the import
 * brought in, one day at a time. The header names the archive and has a
 * filter per day (`PageHero`); under it a band per old edition of the day,
 * each row an imported topic as it was titled in that edition, linked to
 * its page (`ChangeRows`). Nothing measured is shown: no height, rank or
 * count of sources.
 *
 * `/archive` shows the newest day, `/archive/<YYYY-MM-DD>` that day. A day
 * with no old edition, or a value that is not a day, is not found.
 */
import { type Archive, DaySchema, type Language, type SiteMeta } from "@bd/contracts";
import { ChangeRows, type ChangeRowsProps, PageHero } from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteContext, RouteResult } from "../routes.ts";
import { type Translate, translator } from "../strings/index.ts";
import { ARCHIVE_PATH, archiveDayPath } from "./archive-path.ts";
import { siteFooter } from "./footer.tsx";
import { pageLanguages } from "./head.tsx";
import { pageMasthead } from "./masthead.tsx";
import { pageStrip } from "./strip.tsx";
import { localClock } from "./tide.tsx";
import { topicPath } from "./topic.tsx";

export { ARCHIVE_PATH, archiveDayPath };

/** A calendar day as the page's language writes it: "Nov 20". */
function dayLabel(day: string, lang: Language): string {
  return new Intl.DateTimeFormat(lang, { month: "short", day: "numeric", timeZone: "UTC" }).format(
    Date.parse(`${day}T12:00:00Z`),
  );
}

/**
 * The day to send a missing day to: the first later day with an old
 * edition, else the last earlier one, but only inside the archive's span.
 * `days` is newest first.
 */
export function nearestDay(days: Archive["days"], day: string): string | undefined {
  const oldest = days.at(-1)?.day;
  const newest = days[0]?.day;
  if (oldest === undefined || newest === undefined || day < oldest || day > newest) {
    return undefined;
  }
  return [...days].reverse().find((d) => d.day > day)?.day ?? days.find((d) => d.day < day)?.day;
}

/** A text in the page's language, else the first one there is. */
function textIn<T extends { lang: string; text: string }>(texts: readonly T[], lang: Language): T {
  return texts.find((t) => t.lang === lang) ?? (texts[0] as T);
}

/** The bands: one per old edition of the day, its time as its name. */
export function archiveList(
  archive: Archive,
  lang: Language,
  meta: SiteMeta,
  t: Translate,
): ChangeRowsProps {
  return {
    runs: archive.editions.map((edition) => {
      const time = localClock(edition.at, meta.timeZone).at;
      return {
        id: `archive-${edition.slot}`,
        name: time,
        note: t(edition.entries.length === 1 ? "archive.count.one" : "archive.count.other", {
          count: edition.entries.length,
        }),
        rows: edition.entries.map((entry) => ({
          id: `${edition.slot}-${entry.slug}`,
          // A neutral kind: an old appearance is not a v1 change.
          kind: "summary_updated" as const,
          tag: t(entry.version === 1 ? "archive.tag.first" : "archive.tag.again"),
          title: {
            ...textIn(entry.headlines, lang),
            href: pathIn(topicPath(entry.slug), lang, meta),
          },
          time: { text: time, at: edition.at },
        })),
      };
    }),
    empty: t("archive.none"),
  };
}

export async function archivePage(ctx: RouteContext): Promise<RouteResult> {
  const asked = ctx.params.day;
  if (asked !== undefined && !DaySchema.safeParse(asked).success) {
    return new Response("not found", { status: 404 });
  }
  const [meta, edition, archive] = await Promise.all([
    ctx.queries.siteMeta(),
    ctx.queries.edition(),
    ctx.queries.archive(asked === undefined ? {} : { day: asked }),
  ]);
  if (archive === null) {
    // A day inside the archive's span with no old edition: an old edition
    // published after midnight is filed under the next day, so its old
    // address (dated by its file) goes on to the nearest day that has one.
    const all = asked === undefined ? null : await ctx.queries.archive();
    const near = all === null ? undefined : nearestDay(all.days, asked as string);
    if (near === undefined) return new Response("not found", { status: 404 });
    const location = pathIn(archiveDayPath(near), ctx.lang, meta);
    return new Response(null, { status: 302, headers: { location } });
  }
  const t = translator(ctx.lang);
  const day = dayLabel(archive.day, ctx.lang);
  const days = archive.days;
  const oldest = days.at(-1)?.day ?? archive.day;
  const newest = days[0]?.day ?? archive.day;
  const title = `${t("archive.title")}, ${day} · ${meta.siteName}`;
  const languages = pageLanguages(ctx, meta, {
    title,
    description: t("archive.meta", { day }),
    node: { "@type": "CollectionPage" },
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
          <PageHero
            title={t("archive.title")}
            text={t("archive.text", {
              first: dayLabel(oldest, ctx.lang),
              last: dayLabel(newest, ctx.lang),
            })}
            filters={{
              label: t("archive.days"),
              items: days.map((d) => ({
                href: pathIn(archiveDayPath(d.day), ctx.lang, meta),
                label: t("archive.day", { day: dayLabel(d.day, ctx.lang), count: d.appearances }),
                current: d.day === archive.day,
              })),
            }}
          />
          <ChangeRows {...archiveList(archive, ctx.lang, meta, t)} />
        </main>
        {siteFooter(ctx, meta)}
      </Document>
    ),
  };
}
