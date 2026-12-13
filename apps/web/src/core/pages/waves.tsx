/** @jsxImportSource preact */
/**
 * The waves page (front page redesign, 2026-12): `/waves`, the whole
 * ranking of the latest edition, which the front page's index shows only
 * the top of (`indexShown`), and every wave going out, which the front
 * page's fading notices show only the first of (`ebbShown`).
 *
 * Everything shown is the read contract's `edition()`: its ranking, in its
 * order, as the front page's index rows, and its `ebb`, as the front page's
 * notices. With no edition the page says what the front page says.
 */
import type { RankRow } from "@bd/contracts";
import { EmptyState, FadingNotices, Index, PageHero } from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import { INDEX_PHONE_ROWS } from "@bd/ui/tokens";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteContext } from "../routes.ts";
import { translator } from "../strings/index.ts";
import { siteFooter } from "./footer.tsx";
import { fadingNotices, indexRow, noEdition, type Tiers } from "./front.tsx";
import { pageLanguages } from "./head.tsx";
import { pageMasthead } from "./masthead.tsx";
import { pageStrip } from "./strip.tsx";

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
    if (count === 0) {
      return <EmptyState title={t("empty.title")} text={t("ebb.none")} />;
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
        <FadingNotices {...fadingNotices(edition.ebb, meta, ctx.lang, t)} />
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
