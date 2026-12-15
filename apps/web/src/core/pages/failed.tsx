/** @jsxImportSource preact */
/**
 * What a reader sees when something fails (#138, boards 20 and 21).
 *
 * - Not found: an address the site does not have, or one a page's read
 *   says does not exist (an unknown topic, source or edition). Status 404,
 *   in the path's language: the masthead, the lifebuoy and two ways out,
 *   the front page and search (`NotFound`).
 * - Did not load: a page whose own read failed. The masthead stays, and in
 *   the content one paragraph and a retry button that loads the same
 *   address again (`EmptyState`), board 20's "The page did not load" row.
 *   Status 503, never cached.
 *
 * - Too many searches (#419): a reader past `/search`'s rate limit (#410).
 *   Status 429 with `Retry-After`, in the reader's language: the masthead,
 *   one paragraph saying how long to wait, and a retry of the same search
 *   (`EmptyState`). Never cached.
 *
 * A section whose own read fails while the page's does not is replaced in
 * its place on that page (`sectionFailed`); the rest renders.
 *
 * Neither page reads more than it must: with no site settings (the query
 * layer is missing or its first read failed) the page is English with no
 * language menu, as the placeholder is. The not-found page shows the date
 * strip when the latest edition can be read, else the masthead's own tools.
 * Board 20 itself is a reference sheet and is not built as a page.
 */
import type { Edition, Language, SiteMeta } from "@bd/contracts";
import { EmptyState, NotFound } from "@bd/ui/patterns";
import { ThemeSwitch } from "@bd/ui/primitives";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { RouteResult } from "../routes.ts";
import { type Translate, translator } from "../strings/index.ts";
import { siteFooter } from "./footer.tsx";
import { pageLanguages, siteHead } from "./head.tsx";
import { pageMasthead } from "./masthead.tsx";
import { SEARCH_PATH } from "./search.tsx";
import { pageStrip } from "./strip.tsx";

/** The site's name when there are no settings to read it from. */
const NAME = "Breaker Delta";

export interface FailedContext {
  url: URL;
  lang: Language;
  /** The site's settings; null when they could not be read. */
  meta: SiteMeta | null;
}

/** The document around the content: masthead, the content, the footer. */
function page(
  ctx: FailedContext,
  title: string,
  content: VNode,
  edition: Edition | null | undefined,
): VNode {
  const { meta } = ctx;
  const t = translator(ctx.lang);
  const name = meta?.siteName ?? NAME;
  const languages =
    meta === null
      ? { head: siteHead(), menu: null }
      : pageLanguages(ctx, meta, {
          title: `${title} · ${name}`,
          description: t("meta.front"),
          index: false,
        });
  const tools = (
    <>
      {languages.menu}
      <ThemeSwitch toDark={t("theme.toDark")} toLight={t("theme.toLight")} />
    </>
  );
  return (
    <Document
      lang={ctx.lang}
      skip={t("skip.main")}
      title={`${title} · ${name}`}
      head={languages.head}
      {...("data" in languages ? { data: languages.data } : {})}
    >
      {pageMasthead({
        lang: ctx.lang,
        ...(meta === null ? {} : { site: meta }),
        here: ctx.url.origin,
        current: null,
        name,
        ...(meta === null || edition === undefined
          ? { tools }
          : { strip: pageStrip(ctx, meta, edition, languages.menu) }),
      })}
      <main class="page" id={MAIN_ID} tabIndex={-1}>
        {content}
      </main>
      {meta === null ? null : siteFooter(ctx, meta)}
    </Document>
  );
}

const path = (ctx: FailedContext, p: string) =>
  ctx.meta === null ? p : pathIn(p, ctx.lang, ctx.meta);

/**
 * The not-found page. `edition` is the latest edition for the date strip;
 * left out when it could not be read.
 */
export function notFoundPage(ctx: FailedContext, edition?: Edition | null): RouteResult {
  const t = translator(ctx.lang);
  const content = (
    <NotFound
      title={t("notFound.title")}
      text={t("notFound.text")}
      home={{ href: path(ctx, "/"), text: t("notFound.home") }}
      search={{
        href: path(ctx, SEARCH_PATH),
        text: t("notFound.search", { name: ctx.meta?.siteName ?? NAME }),
      }}
      lifebuoy={t("notFound.lifebuoy")}
    />
  );
  return { document: page(ctx, t("notFound.page"), content, edition), status: 404 };
}

/**
 * The same address again, always on this site: leading slashes are folded
 * into one, so a path like `//evil.example/x` cannot become a link to
 * another host.
 */
export function retryHref(url: URL): string {
  return `/${url.pathname.replace(/^\/+/, "")}${url.search}`;
}

/** The page that did not load: the masthead, one paragraph and a retry. */
export function failedPage(ctx: FailedContext): RouteResult {
  const t = translator(ctx.lang);
  const content = (
    <EmptyState
      title={t("failed.title")}
      text={t("failed.text")}
      action={{ href: retryHref(ctx.url), label: t("failed.retry") }}
    />
  );
  return {
    document: page(ctx, t("failed.page"), content, undefined),
    status: 503,
    headers: { "cache-control": "no-store" },
  };
}

/** Past `/search`'s rate limit: how long to wait, and search again after. */
export function tooManySearchesPage(ctx: FailedContext, retryAfter: string): RouteResult {
  const t = translator(ctx.lang);
  const content = (
    <EmptyState
      title={t("busy.title")}
      text={retryAfter === "1" ? t("busy.text.one") : t("busy.text.other", { seconds: retryAfter })}
      action={{ href: retryHref(ctx.url), label: t("failed.retry") }}
    />
  );
  return {
    document: page(ctx, t("busy.page"), content, undefined),
    status: 429,
    headers: { "cache-control": "no-store", "retry-after": retryAfter },
  };
}

type Failing = "newsstand" | "classifieds" | "verdicts";

/**
 * A section whose read failed, in its place: what is missing, that the
 * rest of the page is whole, and that loading the page again brings it.
 */
export function sectionFailed(section: Failing, t: Translate): VNode {
  return <EmptyState title={t(`failed.${section}.title`)} text={t(`failed.${section}.text`)} />;
}
