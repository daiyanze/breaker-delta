/** @jsxImportSource preact */
/**
 * The Echoes page (#135, boards 13 and 14): every echo of the day. The
 * header (`PageHero`) with a filter per kind of source, then the echoes not
 * yet in a wave as classified boxes, each linking to its own URL at its
 * source, then "Already in a wave", a row per echo that links to its wave's
 * topic page. Each list shows its first screen and folds the rest under a
 * "Show N more" button.
 *
 * Both halves draw a source the same way: its group's category gives the
 * generic icon (`kindOf`), and a group the source list does not hold gets
 * the newspaper, `kindOf`'s own default, as on the front page. The read
 * contract has no favicon. A title is the source's own, word for word, in
 * its own language; a time is when the echo was first seen, in the site's
 * time zone (every echo here is of the same day).
 *
 * The page shows no model-written text (#63): only the sources' own titles
 * and names, and the site's own words. So a row says it is part of a wave
 * without naming the wave (a wave's short title is the summary model's);
 * the row's link and its height lead to the wave.
 *
 * The filters are the categories of today's sources, in the contract's
 * order, each its own URL (`?source=<category>`, the rest of the query
 * kept). The read contract filters nothing, so the page reads the whole day
 * and keeps the echoes whose group has that category. Unfiltered, the
 * counts are the contract's totals; filtered, they are the echoes kept.
 */
import {
  type Echoes,
  type EchoItem,
  type Language,
  type SiteMeta,
  type SourceCategory,
  SourceCategorySchema,
  type SourceGroup,
} from "@bd/contracts";
import { type ClassifiedEcho, Classifieds, kindOf, PageHero, WaveEchoes } from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import { ECHOES_SHOWN } from "@bd/ui/tokens";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteContext } from "../routes.ts";
import { type Translate, translator } from "../strings/index.ts";
import { ECHOES_PATH } from "./classifieds.tsx";
import { siteFooter } from "./footer.tsx";
import { pageLanguages } from "./head.tsx";
import { pageMasthead } from "./masthead.tsx";
import { pageStrip } from "./strip.tsx";
import { localClock } from "./tide.tsx";

/** The query parameter a filter sets. */
export const SOURCE_PARAM = "source";

/** The category a URL's `source` names, or null for every source (none, or one that is not a category). */
export function sourceFilter(value: string | null): SourceCategory | null {
  const parsed = SourceCategorySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The categories of the echoes' groups, in the contract's order; with `current` even when none has it. */
export function categoriesOf(
  echoes: readonly Pick<EchoItem, "groupId">[],
  categoryOf: (groupId: string) => SourceCategory | undefined,
  current: SourceCategory | null,
): SourceCategory[] {
  const found = new Set(echoes.map((e) => categoryOf(e.groupId)));
  if (current !== null) found.add(current);
  return SourceCategorySchema.options.filter((c) => found.has(c));
}

/** The page with `category`'s filter, or none, keeping the rest of the query. */
export function filterHref(
  url: Pick<URL, "search">,
  category: SourceCategory | null,
  lang: Language,
  meta: Pick<SiteMeta, "languages" | "defaultLanguage">,
): string {
  const query = new URLSearchParams(url.search);
  if (category === null) query.delete(SOURCE_PARAM);
  else query.set(SOURCE_PARAM, category);
  const search = query.toString();
  return `${pathIn(ECHOES_PATH, lang, meta)}${search === "" ? "" : `?${search}`}`;
}

/** The header's explanation: how many echoes the day has. */
export function heroText(total: number, t: Translate): string {
  if (total === 0) return t("echoes.text.none");
  return total === 1 ? t("echoes.text.one") : t("echoes.text", { count: total });
}

/** The fold's button: how many more there are, and what it reads once open. */
function more(count: number, shown: number, t: Translate) {
  return {
    showAll: t("echoes.more", { count: Math.max(0, count - shown) }),
    showFewer: t("echoes.fewer"),
  };
}

function lists(
  echoes: Echoes,
  groups: readonly SourceGroup[],
  ctx: Pick<RouteContext, "url" | "lang">,
  meta: SiteMeta,
  t: Translate,
): VNode {
  const { lang } = ctx;
  const categories = new Map(groups.map((g) => [g.id, g.category]));
  const categoryOf = (groupId: string) => categories.get(groupId);
  const kind = (groupId: string) => kindOf(categoryOf(groupId) ?? "press");
  const filter = sourceFilter(ctx.url.searchParams.get(SOURCE_PARAM));
  const kept = (e: EchoItem) => filter === null || categoryOf(e.groupId) === filter;
  const single = echoes.single.items.filter(kept);
  // The contract sets `wave` on each; one without it has no topic page to link to.
  const inWave = echoes.inWave.items.flatMap((e) =>
    e.wave !== null && kept(e) ? [{ ...e, wave: e.wave }] : [],
  );
  const singleCount = filter === null ? echoes.single.total : single.length;
  const waveCount = filter === null ? echoes.inWave.total : inWave.length;
  const time = (e: EchoItem) => localClock(e.firstSeenAt, meta.timeZone).at;

  const boxes: ClassifiedEcho[] = single.map((e) => ({
    id: e.id,
    href: e.url,
    source: {
      name: t("classifieds.source", { source: e.groupName, time: time(e) }),
      kind: kind(e.groupId),
    },
    title: e.title,
  }));
  const shown = [...echoes.single.items, ...echoes.inWave.items];
  return (
    <>
      <PageHero
        title={t("echoes.title")}
        text={heroText(echoes.total, t)}
        filters={{
          label: t("echoes.filter"),
          items: [null, ...categoriesOf(shown, categoryOf, filter)].map((c) => ({
            href: filterHref(ctx.url, c, lang, meta),
            label: c === null ? t("echoes.filter.all") : t(`category.${c}`),
            current: c === filter,
          })),
        }}
      />
      <Classifieds
        name={t("classifieds.name")}
        note={
          singleCount === 1
            ? t("echoes.single.note.one")
            : t("echoes.single.note", { count: singleCount })
        }
        bottle={t("classifieds.bottle")}
        echoes={boxes}
        seeks={{
          plain: t("echoes.seeks"),
          sun: t("echoes.seeks.sun"),
          inverse: t("echoes.seeks.inverse"),
        }}
        own={{
          href: `${pathIn("/about", lang, meta)}#own`,
          title: { text: t("classifieds.own"), lang },
          text: t("classifieds.own.text"),
        }}
        none={t("echoes.single.none")}
        more={more(boxes.length, ECHOES_SHOWN.boxes, t)}
      />
      <WaveEchoes
        name={t("echoes.wave.name")}
        note={
          waveCount === 1 ? t("echoes.wave.note.one") : t("echoes.wave.note", { count: waveCount })
        }
        rows={inWave.map((e) => ({
          id: e.id,
          href: pathIn(`/topic/${e.wave.slug}`, lang, meta),
          source: { name: e.groupName, kind: kind(e.groupId) },
          time: time(e),
          title: e.title,
          wave: t("echoes.wave.part"),
          height: e.wave.height,
        }))}
        empty={t("echoes.wave.none")}
        more={more(inWave.length, ECHOES_SHOWN.rows, t)}
      />
    </>
  );
}

export async function echoesPage(ctx: RouteContext): Promise<{ document: VNode }> {
  const [meta, edition, echoes, sources] = await Promise.all([
    ctx.queries.siteMeta(),
    ctx.queries.edition(),
    ctx.queries.echoes(),
    ctx.queries.sources(),
  ]);
  const t = translator(ctx.lang);
  const title = `${t("nav.echoes")} · ${meta.siteName}`;
  const languages = pageLanguages(ctx, meta, {
    title,
    description: t("meta.echoes", { site: meta.siteName }),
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
          current: "echoes",
          name: meta.siteName,
          strip: pageStrip(ctx, meta, edition, languages.menu),
        })}
        <main class="page" id={MAIN_ID} tabIndex={-1}>
          {lists(echoes, sources.groups, ctx, meta, t)}
        </main>
        {siteFooter(ctx, meta)}
      </Document>
    ),
  };
}
