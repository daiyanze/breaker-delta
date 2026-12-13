/** @jsxImportSource preact */
/**
 * The sources page, `/sources` (boards 15 and 16), and a source group's own
 * page, `/sources/<group>` (boards 22 and 23), issue 136. Both read the
 * read contracts' `sources()` and `source(groupId)` only; nothing here
 * writes or names a source the read model did not give.
 *
 * A status is words (SourceRow README): Healthy, Slow since…, Failing
 * since…, Paused, or Not scanned yet. A problem says since when, as a time
 * when it began on the day of the site's last run, else with its date.
 * The bars are each group's echoes over the last 14 days, against the most
 * in its own list (first-hand or relaying).
 *
 * A group's page ends with "Who is inside", the names of what it reads
 * (`memberNames`), all of which count as one source (invariant 3).
 *
 * A group id the read model does not know is a 404.
 */
import type {
  EchoItem,
  Edition,
  Language,
  LocalizedText,
  SiteMeta,
  SourceDetail,
  SourceGroup,
  SourceList as SourceListData,
} from "@bd/contracts";
import {
  kindOf,
  PageHero,
  type RelatedWave,
  RelatedWaves,
  ScanHistory,
  type SourceEcho,
  SourceEchoes,
  SourceHeader,
  SourceList,
  type SourceListRow,
  SourceMembers,
} from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteContext, RouteResult } from "../routes.ts";
import { type Translate, translator } from "../strings/index.ts";
import { echoCountText, webUrl } from "./clippings.tsx";
import { plainTitle } from "./echo-title.ts";
import { siteFooter } from "./footer.tsx";
import { dayIn, headline } from "./front.tsx";
import { pageLanguages } from "./head.tsx";
import { pageMasthead } from "./masthead.tsx";
import { localTime, pageStrip } from "./strip.tsx";
import { topicPath } from "./topic.tsx";
import { stampDate } from "./verdicts.tsx";

export const SOURCES_PATH = "/sources";
export const sourcePath = (groupId: string) => `${SOURCES_PATH}/${encodeURIComponent(groupId)}`;

const pad = (n: number) => String(n).padStart(2, "0");

/** A slot ("20261119T0500", UTC) as an instant. */
export function slotInstant(slot: string): string {
  const [, y, mo, d, h, mi] = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})$/.exec(slot) ?? [];
  return `${y}-${mo}-${d}T${h}:${mi}:00Z`;
}

/**
 * An instant as a status or a scan names it, in the site's time zone: the
 * time alone ("11:00") on `today`'s calendar day, else with its date
 * ("Nov 18, 23:00").
 */
export function clock(at: string, today: string | null, timeZone: string, t: Translate): string {
  const local = localTime(new Date(at), timeZone);
  const time = `${pad(local.hour)}:${pad(local.minute)}`;
  if (today !== null && dayIn(at, timeZone) === today) return time;
  return t("topic.time", { month: t(`month.short.${local.month}`), day: local.day, time });
}

/** A group's status in words, and whether it is a problem (SourceRow README). */
export function statusText(
  status: SourceGroup["status"],
  today: string | null,
  timeZone: string,
  t: Translate,
): { text: string; problem: boolean } {
  switch (status.state) {
    case "late":
    case "failing":
      return {
        text: t(`sources.status.${status.state}`, {
          time: clock(status.since, today, timeZone, t),
        }),
        problem: true,
      };
    default:
      return { text: t(`sources.status.${status.state}`), problem: false };
  }
}

/** A text in the page's language, else the first given. */
function inLanguage(texts: readonly LocalizedText[], lang: Language): LocalizedText {
  return texts.find((x) => x.lang === lang) ?? (texts[0] as LocalizedText);
}

/** The day the site's last run was on, which a status's time is told against. */
const lastRunDay = (meta: SiteMeta) =>
  meta.lastRunAt === null ? null : dayIn(meta.lastRunAt, meta.timeZone);

const tileOf = (group: SourceGroup, t: Translate) =>
  group.role === "first_hand"
    ? { fill: "solid" as const, kind: kindOf(group.category), label: t("source.started") }
    : { fill: "outline" as const, kind: kindOf(group.category), label: t("source.later") };

function row(group: SourceGroup, meta: SiteMeta, lang: Language, t: Translate): SourceListRow {
  return {
    href: pathIn(sourcePath(group.id), lang, meta),
    name: group.name,
    description: inLanguage(group.description, lang),
    tile: tileOf(group, t),
    count: echoCountText(group.echoes14d, t),
    echoes: group.echoes14d,
    status: statusText(group.status, lastRunDay(meta), meta.timeZone, t),
  };
}

/** The header's sentence: how many groups reported at the last scan. */
export function sourcesText(list: SourceListData, meta: SiteMeta, t: Translate): string {
  const total = list.groups.length;
  if (list.lastSlot === null) return t("sources.text.none", { total });
  const at = slotInstant(list.lastSlot);
  const local = localTime(new Date(at), meta.timeZone);
  const time = `${pad(local.hour)}:${pad(local.minute)}`;
  return t("sources.text", { reporting: list.reporting, total, time });
}

function shell(
  ctx: RouteContext,
  meta: SiteMeta,
  edition: Edition | null,
  title: string,
  description: string,
  main: VNode,
): VNode {
  const full = `${title} · ${meta.siteName}`;
  const languages = pageLanguages(ctx, meta, {
    title: full,
    description,
    node: { "@type": "CollectionPage" },
  });
  return (
    <Document
      lang={ctx.lang}
      skip={translator(ctx.lang)("skip.main")}
      title={full}
      head={languages.head}
      data={languages.data}
    >
      {pageMasthead({
        lang: ctx.lang,
        site: meta,
        here: ctx.url.origin,
        current: "sources",
        name: meta.siteName,
        strip: pageStrip(ctx, meta, edition, languages.menu),
      })}
      <main class="page" id={MAIN_ID} tabIndex={-1}>
        {main}
      </main>
      {siteFooter(ctx, meta)}
    </Document>
  );
}

export async function sourcesPage(ctx: RouteContext): Promise<{ document: VNode }> {
  const [meta, edition, list] = await Promise.all([
    ctx.queries.siteMeta(),
    ctx.queries.edition(),
    ctx.queries.sources(),
  ]);
  const t = translator(ctx.lang);
  const rows = (role: SourceGroup["role"]) =>
    list.groups.filter((g) => g.role === role).map((g) => row(g, meta, ctx.lang, t));
  const started = rows("first_hand");
  const spread = rows("relaying");
  return {
    document: shell(
      ctx,
      meta,
      edition,
      t("nav.sources"),
      t("meta.sources", { site: meta.siteName }),
      <>
        <PageHero title={t("sources.title")} text={sourcesText(list, meta, t)} />
        {started.length === 0 ? null : (
          <SourceList
            id="started"
            name={t("sources.started.name")}
            note={t("sources.started.note")}
            rows={started}
          />
        )}
        {spread.length === 0 ? null : (
          <SourceList
            id="spread"
            name={t("sources.spread.name")}
            note={t("sources.spread.note")}
            rows={spread}
          />
        )}
      </>,
    ),
  };
}

/** One of the day's echoes as a row: its time, its own headline, and whether it is in a wave. */
export function echoRow(echo: EchoItem, meta: SiteMeta, lang: Language, t: Translate): SourceEcho {
  const href = webUrl(echo.url);
  const wave = echo.wave;
  return {
    id: echo.id,
    ...(href === undefined ? {} : { href }),
    seen: {
      text: clock(echo.firstSeenAt, lastRunDay(meta), meta.timeZone, t),
      at: echo.firstSeenAt,
    },
    title: plainTitle(echo.title),
    note:
      wave === null
        ? t("group.echoes.seeks")
        : // A wave with no summary yet has no short title (#248).
          wave.shortTitles.length === 0
          ? t("group.echoes.wave", { height: Math.round(wave.height) })
          : t("group.echoes.part", {
              wave: inLanguage(wave.shortTitles, lang).text,
              height: Math.round(wave.height),
            }),
  };
}

/**
 * A wave the group took part in, as `RelatedWaves` draws it: red when it
 * formed on the edition's day (the ranking says when), and the group's
 * place among its sources in the line under it.
 */
function waveCard(
  w: SourceDetail["waves"][number],
  edition: Edition | null,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
): RelatedWave {
  const ranked = edition?.ranking.find((r) => r.slug === w.slug);
  const formedToday =
    ranked !== undefined &&
    edition !== null &&
    dayIn(ranked.formedAt, meta.timeZone) === dayIn(edition.startsAt, meta.timeZone);
  const date = stampDate(w.joinedAt, lang, meta.timeZone);
  return {
    href: pathIn(topicPath(w.slug), lang, meta),
    title: headline(w, lang),
    height: w.height,
    formedToday,
    fading: w.change24h !== null && Math.round(w.change24h) < 0,
    delta:
      w.position === 1
        ? t("group.waves.first", { date })
        : t("group.waves.nth", { position: w.position, date }),
  };
}

function scanBand(detail: SourceDetail, t: Translate): VNode {
  const count = (r: "reported" | "late" | "missed") =>
    detail.scans.filter((s) => s.result === r).length;
  const counts = { reported: count("reported"), late: count("late"), missed: count("missed") };
  return (
    <ScanHistory
      id="scans"
      name={t("group.scans.name")}
      note={t("group.scans.note", { count: detail.scans.length })}
      scans={detail.scans.map((s) => s.result)}
      label={t("group.scans.label", { count: detail.scans.length, ...counts })}
      legend={{
        reported: t("group.scans.reported"),
        late: t("group.scans.late"),
        missed: t("group.scans.missed"),
      }}
      summary={t("group.scans.summary", counts)}
      empty={t("group.scans.empty")}
    />
  );
}

export async function sourcePage(ctx: RouteContext): Promise<RouteResult> {
  const id = ctx.params.group ?? "";
  const [detail, meta, edition] = await Promise.all([
    ctx.queries.source(id),
    ctx.queries.siteMeta(),
    ctx.queries.edition(),
  ]);
  if (detail === null) return new Response("not found", { status: 404 });
  const t = translator(ctx.lang);
  const lang = ctx.lang;
  const { group } = detail;
  const status = statusText(group.status, lastRunDay(meta), meta.timeZone, t);
  const waves = detail.waves.length;
  const members = detail.memberNames.length;
  return {
    document: shell(
      ctx,
      meta,
      edition,
      `${group.name} · ${t("nav.sources")}`,
      t("meta.source", { site: meta.siteName, name: group.name }),
      <>
        <SourceHeader
          breadcrumb={t("topic.breadcrumb")}
          home={{ href: pathIn(SOURCES_PATH, lang, meta), label: t("nav.sources") }}
          here={t(group.role === "first_hand" ? "sources.started.name" : "sources.spread.name")}
          name={group.name}
          tile={tileOf(group, t)}
          text={t("group.text", { description: inLanguage(group.description, lang).text })}
          figures={[
            { value: echoCountText(group.echoesToday, t), label: t("group.today") },
            { value: echoCountText(group.echoes14d, t), label: t("group.days") },
            {
              value: t(waves === 1 ? "group.waves.one" : "group.waves.other", { count: waves }),
              label: t("group.waves.label"),
            },
            {
              value: status.text,
              label:
                group.status.lastScanAt === null
                  ? t("group.noScan")
                  : t("group.lastScan", {
                      time: clock(group.status.lastScanAt, lastRunDay(meta), meta.timeZone, t),
                    }),
              problem: status.problem,
            },
          ]}
        />
        {scanBand(detail, t)}
        <SourceEchoes
          id="today"
          name={t("group.echoes.name")}
          note={t("group.echoes.note")}
          echoes={detail.recentEchoes.map((e) => echoRow(e, meta, lang, t))}
          empty={t("group.echoes.empty")}
        />
        {waves === 0 ? null : (
          <RelatedWaves
            id="waves"
            name={t("group.waves.name")}
            note={t("group.waves.note")}
            waves={detail.waves.map((w) => waveCard(w, edition, meta, lang, t))}
          />
        )}
        {members === 0 ? null : (
          <SourceMembers
            id="inside"
            name={t("group.members.name")}
            note={t(members === 1 ? "group.members.one" : "group.members.other", {
              count: members,
            })}
            members={detail.memberNames}
          />
        )}
      </>,
    ),
  };
}
