/** @jsxImportSource preact */
/**
 * The page of a topic imported from Breaker Delta before 1.0 (ADR 0029,
 * decision 8), at its own `/topic/<slug>`: a heading with the line that says
 * it was imported and never measured, its old text with the earlier ones,
 * and the clippings its links still lead to. No height, rank, source count,
 * life strip or call: nothing on it was measured by the current rules.
 * Built from the topic page's own parts (`PageHero`, `WhatHappened`,
 * `Clippings`).
 */
import type { Edition, ImportedTopicPage, Language, SiteMeta } from "@bd/contracts";
import { PageHero, WhatHappened, type WhatHappenedProps } from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import { topicTag } from "../cache.ts";
import { pathIn } from "../languages.ts";
import type { RouteContext, RouteResult } from "../routes.ts";
import { type Translate, translator } from "../strings/index.ts";
import { archiveDayPath } from "./archive-path.ts";
import { clippingsBand } from "./clippings.tsx";
import { siteFooter } from "./footer.tsx";
import { pageLanguages } from "./head.tsx";
import { pageMasthead } from "./masthead.tsx";
import { pageStrip } from "./strip.tsx";
import { at, inLanguage, WHO_DOES_WHAT, WHO_SECTION } from "./summary.tsx";
import { stampDate } from "./verdicts.tsx";

/** The line under the heading: imported, when it appeared, and why it has no measure. */
export function importedLede(
  topic: Pick<ImportedTopicPage, "appearances" | "firstSeenAt" | "lastSeenAt">,
  lang: Language,
  timeZone: string,
  t: Translate,
): string {
  const date = (instant: string) => stampDate(instant, lang, timeZone);
  const count = topic.appearances.length;
  const first = date(topic.firstSeenAt);
  const last = date(topic.lastSeenAt);
  if (count === 1) return t("imported.lede.one", { first });
  // Two editions of one day (morning and evening) name the day once.
  return first === last
    ? t("imported.lede.day", { count, first })
    : t("imported.lede", { count, first, last });
}

/** "What happened" for an imported topic: its latest old text, with no label or correction. */
export function importedSummary(
  topic: ImportedTopicPage,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
): WhatHappenedProps {
  const { summary } = topic;
  const body = inLanguage(summary.texts, lang, meta.defaultLanguage);
  const when = (instant: string) => at(instant, meta.timeZone, t);
  const reason = (version: number) => ({
    lang,
    text: t(version === 1 ? "imported.reason.first" : "imported.reason.later"),
  });
  return {
    id: "summary",
    name: t("summary.name"),
    summary: {
      kind: "published",
      labels: [],
      corrections: [],
      body: { lang: body.lang, text: body.body },
      version: t(summary.version === 1 ? "summary.version.first" : "summary.version.later", {
        version: summary.version,
        when: when(summary.publishedAt),
      }),
      reason: reason(summary.version),
      model: {
        text: t("imported.model"),
        link: {
          href: pathIn(WHO_DOES_WHAT, lang, meta) + WHO_SECTION,
          text: t("summary.model.link"),
        },
      },
      ...(topic.earlierVersions.length === 0
        ? {}
        : {
            earlier: {
              name: t("summary.earlier", { count: topic.earlierVersions.length }),
              versions: topic.earlierVersions.map((v) => ({
                version: v.version,
                text: t("summary.earlier.version", {
                  version: v.version,
                  when: when(v.publishedAt),
                }),
                reason: reason(v.version),
              })),
            },
          }),
    },
  };
}

export async function importedTopicPage(
  ctx: RouteContext,
  topic: ImportedTopicPage,
  meta: SiteMeta,
  edition: Edition | null,
  /** An instant as the clippings show it (`stripTime` in `topic.tsx`). */
  time: (instant: string) => string,
): Promise<RouteResult> {
  const t = translator(ctx.lang);
  const { groups } = await ctx.queries.sources();
  const heading = inLanguage(topic.headlines, ctx.lang, meta.defaultLanguage);
  const title = `${heading.text} · ${meta.siteName}`;
  const languages = pageLanguages(ctx, meta, {
    title,
    description: t("imported.meta", { headline: heading.text }),
    type: "article",
    node: {
      "@type": "NewsArticle",
      headline: heading.text,
      datePublished: topic.firstSeenAt,
      dateModified: topic.lastSeenAt,
      publisher: { "@type": "Organization", name: meta.siteName },
    },
  });
  // No role is measured for an old link: the band shows none (`plain`).
  const clippings = topic.clippings.map((c) => ({
    ...c,
    role: "pickup" as const,
    mergedFrom: null,
  }));
  const linked = topic.clippings.length;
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
            title={heading.text}
            text={importedLede(topic, ctx.lang, meta.timeZone, t)}
            filters={{
              label: t("imported.editions"),
              // The archive's day of each appearance (ADR 0029, item 9), once each.
              items: [...new Set(topic.appearances.map((a) => a.at.slice(0, 10)))].map((day) => ({
                href: pathIn(archiveDayPath(day), ctx.lang, meta),
                label: stampDate(`${day}T12:00:00Z`, ctx.lang, "UTC"),
                current: false,
              })),
            }}
          />
          <WhatHappened {...importedSummary(topic, meta, ctx.lang, t)} />
          {clippingsBand({ clippings }, groups, time, t, {
            note: t(linked === 1 ? "imported.clippings.one" : "imported.clippings", {
              count: linked,
            }),
          })}
        </main>
        {siteFooter(ctx, meta)}
      </Document>
    ),
    headers: { "cache-tag": topicTag(topic.id) },
  };
}
