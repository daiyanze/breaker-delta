/** @jsxImportSource preact */
/**
 * The Changes page (#134, boards 11 and 12): what each run changed, newest
 * run first. The header with the filters (`PageHero`, #133), then a band
 * per run with its rows (`ChangeRows`), and the link to earlier runs.
 *
 * Everything shown is the read contract's `changes()`: its runs, their
 * time labels and rows, and `nextBefore`. A filter is `?type=<change type>`
 * and earlier runs are `?before=<slot>`, both passed to the query as they
 * are; a value that is not a change type or a slot is ignored, as if it
 * were not there. A row's time is its instant's clock time in the site's
 * time zone.
 */
import {
  type Change,
  type Changes,
  type ChangeType,
  ChangeTypeSchema,
  type Language,
  type SiteMeta,
  SlotSchema,
} from "@bd/contracts";
import {
  CHANGE_KINDS,
  ChangeRows,
  type ChangeRowsItem,
  type ChangeRowsProps,
  PageHero,
  type PageHeroProps,
} from "@bd/ui/patterns";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteContext } from "../routes.ts";
import { type Translate, translator } from "../strings/index.ts";
import { siteFooter } from "./footer.tsx";
import { headline } from "./front.tsx";
import { pageLanguages } from "./head.tsx";
import { pageMasthead } from "./masthead.tsx";
import { pageStrip } from "./strip.tsx";
import { localClock } from "./tide.tsx";
import { topicPath } from "./topic.tsx";

export const CHANGES_PATH = "/changes";

/** What the page shows: one kind or every kind, and the runs before a slot or the latest. */
export interface ChangesView {
  type: ChangeType | null;
  before: string | null;
}

/** The view a URL asks for; a value that is not a change type or a slot is left out. */
export function changesView(url: URL): ChangesView {
  const type = ChangeTypeSchema.safeParse(url.searchParams.get("type"));
  const before = SlotSchema.safeParse(url.searchParams.get("before"));
  return {
    type: type.success ? type.data : null,
    before: before.success ? before.data : null,
  };
}

/** The page's path for a view, in `lang`. */
export function changesHref(view: ChangesView, lang: Language, meta: SiteMeta): string {
  const params = new URLSearchParams();
  if (view.type !== null) params.set("type", view.type);
  if (view.before !== null) params.set("before", view.before);
  const query = params.toString();
  return pathIn(CHANGES_PATH, lang, meta) + (query === "" ? "" : `?${query}`);
}

/** A text in the page's language, else the first one there is. */
function textIn<T extends { lang: string; text: string }>(texts: readonly T[], lang: Language) {
  return texts.find((t) => t.lang === lang) ?? texts[0];
}

/** One row: the kind's tag, the topic's headline as the link to its page, the detail, the time. */
export function changeRow(
  change: Change,
  lang: Language,
  meta: SiteMeta,
  t: Translate,
): ChangeRowsItem {
  const title = headline(change.topic, lang);
  const detail = textIn(change.detail, lang);
  return {
    id: change.id,
    kind: change.type,
    tag: t(`changes.tag.${change.type}`),
    title: { ...title, href: pathIn(topicPath(change.topic.slug), lang, meta) },
    ...(detail === undefined ? {} : { detail }),
    time: { text: localClock(change.at, meta.timeZone).at, at: change.at },
  };
}

/** The filters: Everything, then one per kind, each on the latest runs. */
export function changeFilters(
  view: ChangesView,
  lang: Language,
  meta: SiteMeta,
  t: Translate,
): NonNullable<PageHeroProps["filters"]> {
  const item = (type: ChangeType | null, label: string) => ({
    href: changesHref({ type, before: null }, lang, meta),
    label,
    current: view.type === type,
  });
  return {
    label: t("changes.filter"),
    items: [
      item(null, t("changes.all")),
      ...CHANGE_KINDS.map((kind) => item(kind, t(`changes.filter.${kind}`))),
    ],
  };
}

/** The list: a band per run, and the link to earlier runs when there are some. */
export function changeList(
  changes: Changes,
  view: ChangesView,
  lang: Language,
  meta: SiteMeta,
  t: Translate,
): ChangeRowsProps {
  const { nextBefore } = changes;
  return {
    runs: changes.runs.map((run) => ({
      id: `changes-${run.slot}`,
      name: run.label,
      note: t(run.changes.length === 1 ? "changes.count.one" : "changes.count.other", {
        count: run.changes.length,
      }),
      rows: run.changes.map((c) => changeRow(c, lang, meta, t)),
    })),
    empty: t(
      view.type !== null
        ? "changes.none.kind"
        : view.before !== null
          ? "changes.none.earlier"
          : "changes.none",
    ),
    ...(nextBefore === null
      ? {}
      : {
          earlier: {
            href: changesHref({ type: view.type, before: nextBefore }, lang, meta),
            text: t("changes.earlier"),
          },
        }),
  };
}

export async function changesPage(ctx: RouteContext): Promise<{ document: VNode }> {
  const view = changesView(ctx.url);
  const [meta, edition, changes] = await Promise.all([
    ctx.queries.siteMeta(),
    ctx.queries.edition(),
    ctx.queries.changes({
      ...(view.before === null ? {} : { before: view.before }),
      ...(view.type === null ? {} : { types: [view.type] }),
    }),
  ]);
  const t = translator(ctx.lang);
  const title = `${t("nav.changes")} · ${meta.siteName}`;
  const languages = pageLanguages(ctx, meta, {
    title,
    description: t("meta.changes", { site: meta.siteName }),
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
          current: "changes",
          name: meta.siteName,
          strip: pageStrip(ctx, meta, edition, languages.menu),
        })}
        <main class="page" id={MAIN_ID} tabIndex={-1}>
          <PageHero
            title={t("changes.title")}
            text={t("changes.text")}
            filters={changeFilters(view, ctx.lang, meta, t)}
          />
          <ChangeRows {...changeList(changes, view, ctx.lang, meta, t)} />
        </main>
        {siteFooter(ctx, meta)}
      </Document>
    ),
  };
}
