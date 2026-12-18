/** @jsxImportSource preact */
/**
 * The waves page (front page redesign, 2026-12): `/waves`, the whole
 * ranking of the latest edition, which the front page's index shows only
 * the top of (`indexShown`).
 *
 * Everything shown is the read contract's `edition()`: its ranking, in its
 * order, as the front page's index rows. With no edition the page says what
 * the front page says.
 */
import type { Edition, RankRow } from "@bd/contracts";
import { EmptyState, Index, PageHero, SourceEchoes } from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import { INDEX_PHONE_ROWS } from "@bd/ui/tokens";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteContext } from "../routes.ts";
import { type Translate, translator } from "../strings/index.ts";
import { siteFooter } from "./footer.tsx";
import { indexRow, noEdition, type Tiers } from "./front.tsx";
import { pageLanguages } from "./head.tsx";
import { pageMasthead } from "./masthead.tsx";
import { localTime, pageStrip } from "./strip.tsx";
import { stripTime } from "./topic.tsx";

/**
 * The early signals of `edition` (#677), at the top of the page: topics not
 * yet a wave whose attention score passed, each a row linking to the echo
 * where it was first seen, labelled unconfirmed. Nothing when there is none.
 * When the rows carry radar's facts (`waveAlgorithm` `radar`, ADR 0038) the
 * band is radar's resonances, each with its early score.
 */
export function earlySignals(edition: Edition, timeZone: string, t: Translate): VNode | null {
  if (edition.early.length === 0) return null;
  // The clock alone on the edition's own day, as the rows' narrow column fits; else the date too.
  const day = (at: string) => {
    const { year, month, day } = localTime(new Date(at), timeZone);
    return `${year}-${month}-${day}`;
  };
  const pad = (n: number) => String(n).padStart(2, "0");
  const seen = (at: string) => {
    if (day(at) !== day(edition.startsAt)) return stripTime(at, timeZone, t);
    const { hour, minute } = localTime(new Date(at), timeZone);
    return `${pad(hour)}:${pad(minute)}`;
  };
  const radar = edition.early.some((s) => s.event !== null);
  return (
    <SourceEchoes
      id="early"
      name={t(radar ? "resonance.name" : "early.name")}
      note={t(radar ? "resonance.note" : "early.note")}
      empty=""
      echoes={edition.early.map((s) => ({
        id: s.id,
        href: s.url,
        seen: { text: seen(s.firstSeenAt), at: s.firstSeenAt },
        title: s.sourceHeadline,
        note: radar
          ? t(s.sourceCount === 1 ? "resonance.row.one" : "resonance.row.other", {
              group: s.groupName,
              sources: s.sourceCount,
              score: Math.round(s.event?.early ?? 0),
            })
          : t(s.sourceCount === 1 ? "early.row.one" : "early.row.other", {
              group: s.groupName,
              sources: s.sourceCount,
              score: s.score,
            }),
      }))}
    />
  );
}

export async function wavesPage(ctx: RouteContext): Promise<{ document: VNode }> {
  // Together: each statement is a round trip to D1 on Cloudflare (#514).
  const [edition, meta] = await Promise.all([ctx.queries.edition(), ctx.queries.siteMeta()]);
  const t = translator(ctx.lang);
  const title = `${t("waves.name")} · ${meta.siteName}`;
  const languages = pageLanguages(ctx, meta, {
    title,
    description: t("meta.waves", { site: meta.siteName }),
    node: { "@type": "CollectionPage" },
  });
  const body = (): VNode => {
    if (edition === null) return noEdition(meta, ctx.lang, t);
    const count = edition.ranking.length;
    const early = earlySignals(edition, meta.timeZone, t);
    if (count === 0) {
      return (
        <>
          <EmptyState title={t("empty.title")} text={t("ebb.none")} />
          {early}
        </>
      );
    }
    const tiers: Tiers = {
      edition,
      t,
      lang: ctx.lang,
      timeZone: meta.timeZone,
      href: (row: RankRow) => pathIn(`/topic/${row.slug}`, ctx.lang, meta),
    };
    return (
      <>
        <PageHero
          title={t("waves.title")}
          text={
            count === 1
              ? t("waves.one", { label: edition.label })
              : t("waves.text", { count, label: edition.label })
          }
        />
        {early}
        <Index
          id="index"
          name={t("waves.ranking")}
          order={t("index.order")}
          rows={edition.ranking.map((r) => indexRow(r, tiers))}
          note={t("index.key")}
          showAll={t("index.showAll", { count })}
          showFewer={t("index.showFewer", { count: INDEX_PHONE_ROWS })}
          whole
        />
      </>
    );
  };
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
          current: "waves",
          name: meta.siteName,
          strip: pageStrip(ctx, meta, edition, languages.menu),
        })}
        <main class="page" id={MAIN_ID} tabIndex={-1}>
          {body()}
        </main>
        {siteFooter(ctx, meta)}
      </Document>
    ),
  };
}
