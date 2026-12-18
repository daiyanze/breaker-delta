/** @jsxImportSource preact */
/**
 * The topic page, `/topic/<slug>` (boards 03 and 04): its header (#125),
 * the life of the wave (#126, `life.ts`), "What happened" (#127,
 * `summary.tsx`), then the clippings and the waves also up (#128). The
 * call, the wave's test and verdict, was taken off the page in 2026-12.
 *
 * Later in its life (#151, board 44): a flat topic says so under the
 * breadcrumb, shows its peak in place of its height and has a strip of
 * when it formed, peaked and went flat; every section below
 * stays. A topic others were merged into names each under the breadcrumb.
 *
 * A slug no topic has is a 404. One that was merged into another topic
 * moves permanently to it, in the same language and with the same query.
 * With no published summary (withdrawn or none) the header names the topic
 * by its first source's own headline, with no short name (`named`): the
 * model's headlines are the summary's titles.
 */
import type { Edition, Language, SiteMeta, TopicPage } from "@bd/contracts";
import {
  echoStackLayers,
  type TopicCell,
  type TopicDots,
  TopicHeader,
  type TopicHeaderProps,
  type TopicNoteRun,
  WaveLife,
  WhatHappened,
} from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import { topicTag } from "../cache.ts";
import { cardPath } from "../card-path.ts";
import { pathIn } from "../languages.ts";
import type { RouteContext, RouteResult } from "../routes.ts";
import { type StringKey, type Translate, translator } from "../strings/index.ts";
import { allLinked, clippingsBand } from "./clippings.tsx";
import { stampDate } from "./dates.ts";
import { siteFooter } from "./footer.tsx";
import { change, dayBefore, dayIn, headline } from "./front.tsx";
import { organizationId, pageLanguages, siteBase } from "./head.tsx";
import { importedTopicPage } from "./imported.tsx";
import { waveLife } from "./life.ts";
import { pageMasthead } from "./masthead.tsx";
import { newsImage } from "./news-image.ts";
import { relatedBand } from "./related.tsx";
import { localTime, pageStrip } from "./strip.tsx";
import { named, whatHappened } from "./summary.tsx";

export const topicPath = (slug: string) => `/topic/${slug}`;

/**
 * The topic as JSON: the topic read model's path in `/api/v1` (#68,
 * `../api.ts`), by the same slug. It holds every language, so it has no
 * language prefix.
 */
export const topicJsonPath = (slug: string) => `/api/v1/topics/${slug}`;

/** An instant as the strip shows it, in the site's time zone: "Nov 12, 18:00". */
export function stripTime(at: string, timeZone: string, t: Translate): string {
  const local = localTime(new Date(at), timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return t("topic.time", {
    month: t(`month.short.${local.month}`),
    day: local.day,
    time: `${pad(local.hour)}:${pad(local.minute)}`,
  });
}

/**
 * The dots of the sources cell: the fetch groups of the topic's echoes, the
 * ones where the story started apart from the ones that picked it up. None
 * when they do not add up to `sourceCount`: the dots never show another
 * number than the one beside them.
 */
export function sourceDots(
  topic: Pick<TopicPage, "clippings" | "sourceCount">,
  t: Translate,
): TopicDots | undefined {
  const groups = new Set(topic.clippings.map((c) => c.groupId));
  if (groups.size !== topic.sourceCount) return undefined;
  const started = topic.clippings.filter((c) => c.role === "origin").map((c) => c.groupId);
  const origin = new Set(started).size;
  const pickup = groups.size - origin;
  return { origin, pickup, label: t("topic.sources.split", { origin, pickup }) };
}

/** The sources cell. */
function sourcesCell(topic: TopicPage, t: Translate): TopicCell {
  const dots = sourceDots(topic, t);
  const { sourceCount } = topic;
  return {
    main: t(sourceCount === 1 ? "topic.sources.one" : "topic.sources.other", {
      count: sourceCount,
    }),
    note: t("topic.sources.note"),
    ...(dots === undefined ? {} : { dots }),
  };
}

/** The words v2 uses for a flat topic, and radar's for an ebbing or closed one (ADR 0038). */
const EBB = {
  "topic.flat": "topic.ebb",
  "life.event.went_flat": "life.event.ebbed",
  "topic.wentFlat": "topic.ebbed",
  "topic.wentFlat.undated": "topic.ebbed.undated",
  "topic.lead.flat": "topic.lead.ebb",
} as const satisfies Partial<Record<StringKey, StringKey>>;
const CLOSED = {
  ...EBB,
  "topic.flat": "topic.closed",
  "topic.wentFlat": "topic.closedNote",
  "topic.wentFlat.undated": "topic.closedNote",
} as const satisfies Partial<Record<StringKey, StringKey>>;

/**
 * `t` with radar's words where v2 says "flat" (ADR 0038, section 7): an
 * ebbing wave is 退潮, a closed one is closed. A topic with no radar facts
 * (`waveAlgorithm` `v2`) keeps v2's words.
 */
export function eventWords(topic: Pick<TopicPage, "event">, t: Translate): Translate {
  const state = topic.event?.state;
  const words: Partial<Record<StringKey, StringKey>> | null =
    state === "ebb" ? EBB : state === "closed" ? CLOSED : null;
  if (words === null) return t;
  const plain = t as (key: StringKey, ...values: unknown[]) => string;
  return ((key: StringKey, ...values: unknown[]) =>
    plain(words[key] ?? key, ...values)) as Translate;
}

/**
 * A flat topic's strip (board 44): when it formed, when it peaked and how
 * high, when it went flat, and its sources, as a wave's.
 */
function flatCells(
  topic: TopicPage,
  time: (at: string) => string,
  date: (at: string) => string,
  t: Translate,
): TopicHeaderProps["cells"] {
  const { wentFlatAt, peak } = topic;
  return [
    { main: time(topic.formedAt), note: t("topic.since.flat") },
    { main: date(peak.at), note: t("life.event.peak", { height: Math.round(peak.height) }) },
    wentFlatAt === null
      ? { main: t("topic.flat"), note: t("topic.flat.now") }
      : { main: date(wentFlatAt), note: t("life.event.went_flat") },
    sourcesCell(topic, t),
  ];
}

function cells(
  topic: TopicPage,
  edition: Edition | null,
  timeZone: string,
  t: Translate,
): TopicHeaderProps["cells"] {
  const time = (at: string) => stripTime(at, timeZone, t);
  const of = { count: edition?.waveCount ?? 0 };
  const rank =
    topic.rank === null
      ? {
          main: t("topic.flat"),
          note:
            topic.wentFlatAt === null
              ? t("topic.flat.now")
              : t("topic.flat.since", { time: time(topic.wentFlatAt) }),
        }
      : {
          main: t("topic.rank", { rank: topic.rank }),
          ...(edition === null
            ? { note: t("topic.rank.alone") }
            : { note: t("topic.rank.of", of), short: t("topic.rank.of.short", of) }),
        };
  const { echoCount } = topic;
  return [
    rank,
    sourcesCell(topic, t),
    {
      main: t(echoCount === 1 ? "topic.echoes.one" : "topic.echoes.other", { count: echoCount }),
      note: t(allLinked(topic) ? "topic.echoes.linked" : "topic.echoes.note"),
    },
    {
      main: time(topic.formedAt),
      note: t(topic.state === "up" ? "topic.since.up" : "topic.since.flat"),
    },
  ];
}

/** "Formed today" is the edition's day in the site's time zone, as on the front page. */
function formedOn(topic: Pick<TopicPage, "formedAt">, edition: Edition | null, timeZone: string) {
  if (edition === null) return "earlier";
  const today = dayIn(edition.startsAt, timeZone);
  const day = dayIn(topic.formedAt, timeZone);
  return day === today ? "today" : day === dayBefore(today) ? "yesterday" : "earlier";
}

/**
 * The lines under the breadcrumb (board 44): that a flat topic went flat,
 * then each topic merged into this one, oldest first. A merged topic is
 * named by its short title in `lang`, else by its first source's own
 * headline, in that headline's language. Short titles are the model's: with
 * no published summary the page shows none of its words (`named`), so the
 * source's headline names it.
 */
export function topicNotes(
  topic: Pick<TopicPage, "state" | "wentFlatAt" | "mergedFrom" | "summary">,
  date: (at: string) => string,
  lang: Language,
  t: Translate,
): TopicNoteRun[][] {
  const flat =
    topic.state !== "flat"
      ? []
      : [
          [
            topic.wentFlatAt === null
              ? t("topic.wentFlat.undated")
              : t("topic.wentFlat", { date: date(topic.wentFlatAt) }),
          ],
        ];
  const merged = topic.mergedFrom.map((m): TopicNoteRun[] => {
    const titles = topic.summary.status === "published" ? m.shortTitles : [];
    const name = titles.find((s) => s.lang === lang) ?? m.sourceHeadline;
    const values = { name: "{name}", date: date(m.mergedAt), count: m.echoCount };
    const text = t(m.echoCount === 1 ? "topic.merged.one" : "topic.merged.other", values);
    const [before = "", after = ""] = text.split("{name}");
    return [before, { text: name.text, lang: name.lang }, after];
  });
  return [...flat, ...merged];
}

/**
 * The sentence under the headline (#647): what the page measured, from
 * code's figures only, so it can be quoted on its own.
 */
export function topicLead(
  topic: TopicPage,
  meta: Pick<SiteMeta, "siteName">,
  time: (at: string) => string,
  t: Translate,
): string {
  const values = {
    sources: topic.sourceCount,
    echoes: topic.echoCount,
    name: meta.siteName,
    formed: time(topic.formedAt),
    height: Math.round(topic.height),
  };
  return topic.state === "flat" && topic.wentFlatAt !== null
    ? t("topic.lead.flat", { ...values, flat: time(topic.wentFlatAt) })
    : t("topic.lead", values);
}

/** A lead time in the page's words: minutes under an hour, hours under two days, else days. */
export function spanText(minutes: number, t: Translate): string {
  if (minutes < 60) return t("span.minutes", { count: Math.max(1, minutes) });
  const hours = Math.round(minutes / 60);
  if (hours < 48) return t("span.hours", { count: hours });
  const days = Math.round(hours / 24);
  return days === 1 ? t("span.day") : t("span.days", { count: days });
}

/**
 * How early the story was seen (#677): the sentences after the lead, from
 * the read contract's lead times, which code computed (`leadTimes`).
 */
export function leadTimeSentences(topic: Pick<TopicPage, "leadTime">, t: Translate): string[] {
  const { toWave, toMedia } = topic.leadTime;
  return [
    toWave === 0 ? t("lead.atOnce") : t("lead.wave", { span: spanText(toWave, t) }),
    toMedia === null
      ? t("lead.noMedia")
      : toMedia === 0
        ? t("lead.mediaFirst")
        : t("lead.media", { span: spanText(toMedia, t) }),
  ];
}

/** The header of `topic` in `lang`; `edition` is the latest one, null when there is none. */
export function topicHeader(
  topic: TopicPage,
  edition: Edition | null,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
): TopicHeaderProps {
  const formed = formedOn(topic, edition, meta.timeZone);
  const moved = change(topic, formed, t);
  // With no change to show: a wave says when it formed, a flat topic nothing.
  const told = topic.change24h !== null || (topic.state === "up" && edition !== null);
  const here = topic.shortTitles.find((s) => s.lang === lang)?.text;
  const path = pathIn(topicPath(topic.slug), lang, meta);
  const flat = topic.state === "flat";
  const date = (at: string) => stampDate(at, lang, meta.timeZone);
  const time = (at: string) => stripTime(at, meta.timeZone, t);
  const notes = topicNotes(topic, date, lang, t);
  return {
    id: "topic-title",
    breadcrumb: t("topic.breadcrumb"),
    home: { href: pathIn("/", lang, meta), label: t("nav.front") },
    ...(here === undefined ? {} : { here }),
    copy: {
      path,
      label: t("topic.copy"),
      copied: t("topic.copied"),
      failed: t("topic.notCopied"),
    },
    json: { href: topicJsonPath(topic.slug), label: t("topic.json") },
    ...(notes.length === 0 ? {} : { notes }),
    ...(topic.rank === 1
      ? { kicker: t(formed === "today" ? "headline.kicker.formed" : "headline.kicker.tallest") }
      : {}),
    title: headline(topic, lang),
    lead: [topicLead(topic, meta, time, t), ...leadTimeSentences(topic, t)].join(
      lang === "en" ? " " : "",
    ),
    fading: moved.fading || flat,
    height: topic.height,
    // A flat topic's number is its peak, so no change is told beside it.
    ...(flat ? { peak: { height: topic.peak.height, label: t("topic.peak") } } : {}),
    stackLabel: t("echoStack.label", { layers: echoStackLayers(topic.height) }),
    ...(told && !flat ? { delta: moved.delta } : {}),
    cells: flat ? flatCells(topic, time, date, t) : cells(topic, edition, meta.timeZone, t),
  };
}

/**
 * Reports a topic page's structured data names as `isBasedOn` (#647): a
 * bound on the page's size, like a page's length, not a pipeline rule.
 */
export const BASED_ON_MAX = 20;

/**
 * When the page last changed in substance (#647): its newest summary,
 * withdrawal or correction, else when the wave formed.
 */
export function modifiedAt(topic: TopicPage): string {
  const times = [
    topic.formedAt,
    ...topic.corrections.map((c) => c.at),
    topic.summary.status === "published" ? topic.summary.publishedAt : null,
    topic.summary.status === "withdrawn" ? topic.summary.withdrawnAt : null,
  ].filter((at): at is string => at !== null);
  return times.reduce((latest, at) => (Date.parse(at) > Date.parse(latest) ? at : latest));
}

export async function topicPage(ctx: RouteContext): Promise<RouteResult> {
  // Together: each statement is a round trip to D1 on Cloudflare (#514).
  const [lookup, meta, edition] = await Promise.all([
    ctx.queries.topic(ctx.params.slug ?? ""),
    ctx.queries.siteMeta(),
    ctx.queries.edition(),
  ]);
  if (lookup === null) return new Response("not found", { status: 404 });
  if (lookup.kind === "redirect") {
    const location = pathIn(topicPath(lookup.to), ctx.lang, meta) + ctx.url.search;
    return new Response(null, { status: 301, headers: { location } });
  }
  if (lookup.kind === "imported") {
    const t = translator(ctx.lang);
    return importedTopicPage(ctx, lookup.topic, meta, edition, (at) =>
      stripTime(at, meta.timeZone, t),
    );
  }
  const { topic } = lookup;
  const t = eventWords(topic, translator(ctx.lang));
  const { slug } = topic;
  // A page names only a card there is: the query layer may have none for it.
  // Without one, the preview image is the About card (`siteCardOf`).
  const [shared, { groups }] = await Promise.all([
    ctx.cards ? ctx.queries.shareCard({ kind: "topic", slug, lang: ctx.lang }) : null,
    ctx.queries.sources(),
  ]);
  const card = ctx.cards && shared !== null;
  const base = topicHeader(named(topic), edition, meta, ctx.lang, t);
  const title = `${base.title.text} · ${meta.siteName}`;
  const languages = pageLanguages(ctx, meta, {
    title,
    description: t("meta.topic", {
      headline: base.title.text,
      sources: topic.sourceCount,
      echoes: topic.echoCount,
    }),
    type: "article",
    card: card ? cardPath(slug, ctx.lang, "landscape") : undefined,
    node: {
      "@type": "NewsArticle",
      headline: base.title.text,
      datePublished: topic.formedAt,
      dateModified: modifiedAt(topic),
      author: { "@id": organizationId(siteBase(ctx.url, meta)) },
      publisher: { "@id": organizationId(siteBase(ctx.url, meta)) },
      // The reports it rests on, by the URLs code mapped from echo IDs (invariant 2).
      isBasedOn: topic.clippings.slice(0, BASED_ON_MAX).map((c) => c.url),
    },
  });
  const header: TopicHeaderProps = {
    ...base,
    ...(card
      ? {
          save: {
            href: cardPath(slug, ctx.lang, "tall"),
            file: `${slug}-${ctx.lang}.png`,
            label: t("topic.save"),
          },
        }
      : {}),
  };
  const time = (at: string) => stripTime(at, meta.timeZone, t);
  const formed = (formedAt: string) => formedOn({ formedAt }, edition, meta.timeZone);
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
          <TopicHeader {...header} />
          <WaveLife
            {...waveLife(topic, {
              formedToday: formedOn(topic, edition, meta.timeZone) === "today",
              timeZone: meta.timeZone,
              t,
            })}
          />
          <WhatHappened
            {...whatHappened(topic, topicPath(topic.slug), meta, ctx.lang, t)}
            {...(meta.newsImages ? { image: newsImage(topic, t) } : {})}
          />
          {clippingsBand(topic, groups, time, t)}
          {relatedBand(topic, edition, formed, meta, ctx.lang, t)}
        </main>
        {siteFooter(ctx, meta)}
      </Document>
    ),
    // The page cache drops it when a run changes this topic (#70).
    headers: { "cache-tag": topicTag(topic.id) },
  };
}
