/** @jsxImportSource preact */
/**
 * The tide page (owner, 2026-12-19: "潮汐表单独做成一页"): the tide table
 * band (`tide.tsx`, #121), which closed the front page before, and nothing
 * else (owner, the same day: no newsstand under it). It shows the latest
 * edition; the band's ranges (`?tide=24h`, `?tide=7d`) are this page's own
 * addresses. With too few waves formed today for a chart, the band says so
 * and keeps its ranges.
 */
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import type { RouteContext } from "../routes.ts";
import { translator } from "../strings/index.ts";
import { siteFooter } from "./footer.tsx";
import { headline, noEdition } from "./front.tsx";
import { pageLanguages } from "./head.tsx";
import { pageMasthead } from "./masthead.tsx";
import { pageStrip } from "./strip.tsx";
import { TIDE_PATH, tideBand } from "./tide.tsx";

export async function tidePage(ctx: RouteContext): Promise<{ document: VNode }> {
  // Together: each statement is a round trip to D1 on Cloudflare (#514).
  const [edition, meta] = await Promise.all([ctx.queries.edition(), ctx.queries.siteMeta()]);
  const t = translator(ctx.lang);
  const title = `${t("tide.name")} · ${meta.siteName}`;
  const languages = pageLanguages(ctx, meta, {
    title,
    description: t("meta.tide", { site: meta.siteName }),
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
          current: "tide",
          name: meta.siteName,
          strip: pageStrip(ctx, meta, edition, languages.menu),
        })}
        <main class="page" id={MAIN_ID} tabIndex={-1}>
          {edition === null
            ? noEdition(meta, ctx.lang, t)
            : tideBand(edition, meta, ctx.lang, t, (row) => headline(row, ctx.lang), ctx.url, true)}
        </main>
        {siteFooter(ctx, meta)}
      </Document>
    ),
  };
}
