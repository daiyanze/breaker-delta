/** @jsxImportSource preact */
/** What every page of the site adds to the `<head>` after the stylesheet, and its language menu. */
import { LANGUAGE_TAGS, type SiteMeta } from "@bd/contracts";
import { LanguageMenu } from "@bd/ui/patterns";
import type { JsonLd, JsonValue } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { CARD_SIZE, cardOrigin, type SiteCardName, siteCardPath } from "../card-path.ts";
import { AGENT_LINKS, FEED_PATH } from "../files.ts";
import { ICON_LINKS } from "../icon.ts";
import { alternates, locate, pathIn } from "../languages.ts";
import type { RouteContext } from "../routes.ts";
import { LANGUAGE_NAMES, translator } from "../strings/index.ts";
import { SEARCH_PATH } from "./search.tsx";

/**
 * The robots rule, the icons, the page in each language, then the files
 * for agents (`AGENT_LINKS`: llms.txt, OpenAPI, AI Catalog). A page is
 * `noindex` unless its caller says it may be indexed (`pageLanguages`: a
 * public page at the `canonicalOrigin` setting's origin): the desk, a
 * placeholder and a page without a page's metadata never are.
 */
export function siteHead(
  languages: readonly { hreflang: string; href: string }[] = [],
  index = false,
): VNode {
  return (
    <>
      {index ? null : <meta name="robots" content="noindex" />}
      {ICON_LINKS.map((link) => (
        <link key={link.href} {...link} />
      ))}
      {languages.map((l) => (
        <link key={l.hreflang} rel="alternate" hreflang={l.hreflang} href={l.href} />
      ))}
      {AGENT_LINKS.map((l) => (
        <link key={l.href} rel={l.rel} type={l.type} title={l.title} href={l.href} />
      ))}
    </>
  );
}

/**
 * Sections whose pages show the front page's card: the front page, and the
 * ones board 47 names that are still on the site (Sources, Search). An edition departs
 * from the board: its catch-all ("any page without a card of its own") would
 * give it the About card. Showing the front page's is the agent's choice,
 * left for the owner.
 */
const FRONT_SECTIONS = ["", "edition", "sources", "search"];

/**
 * Which of the site's own cards a page without one of its own shows (#154):
 * the front page's on the front page
 * and on Sources and Search (board 47), and on an edition
 * (the agent's choice, departing from the board's catch-all); About's on every other page, a topic with no card of
 * its own included (board 47: "any page without a card of its own").
 */
export function siteCardOf(path: string): SiteCardName {
  return FRONT_SECTIONS.includes(path.split("/")[1] ?? "") ? "front" : "about";
}

/** The preview image of a shared link: a landscape card (#129, #154). */
function cardHead(href: string): VNode {
  const { width, height } = CARD_SIZE.landscape;
  return (
    <>
      <meta property="og:image" content={href} />
      <meta property="og:image:type" content="image/png" />
      <meta property="og:image:width" content={String(width)} />
      <meta property="og:image:height" content={String(height)} />
      <meta name="twitter:card" content="summary_large_image" />
    </>
  );
}

/** A schema.org node: its `@type`, then any of its properties. */
export type SchemaNode = { readonly "@type": string; readonly [key: string]: JsonValue };

/** What a page says about itself to search engines and link previews (#71). */
export interface PageMeta {
  /** The page's `<title>`, also its shared link's title (`og:title`, #69). */
  title: string;
  /** One or two sentences on what the page holds (`description`, `og:description`). */
  description: string;
  /** `og:type`: "article" for a topic page, else "website". */
  type?: "website" | "article";
  /** The page's own card under `/og/`; without one, `siteCardOf` picks a site card. */
  card?: string | undefined;
  /** The page's schema.org node; a `WebPage` when not given. */
  node?: SchemaNode;
  /**
   * `false` for a page no search engine should list even at the canonical
   * origin: search results, a reader's own subscription or confirmation,
   * an error. Such a page has no canonical link either.
   */
  index?: false;
}

/**
 * Whether search engines may index a page (#647): only at the `canonicalOrigin`
 * setting's origin, so the same pages at another address (`workers.dev`, a
 * preview, local mode, an instance with no public address yet) stay out of
 * search, and only when the page does not opt out (`PageMeta.index`).
 */
export function indexable(
  url: URL,
  meta: Pick<SiteMeta, "canonicalOrigin">,
  page: Pick<PageMeta, "index">,
): boolean {
  return page.index !== false && meta.canonicalOrigin !== "" && url.origin === meta.canonicalOrigin;
}

/** The site's `Organization` node's `@id` at `base`: a page's publisher and author (#647). */
export const organizationId = (base: string) => `${base}/#organization`;

/** The origin a page's links and structured data use: the canonical one when set (#647). */
export const siteBase = (url: URL, meta: Pick<SiteMeta, "canonicalOrigin">) =>
  meta.canonicalOrigin || url.origin;

/**
 * The page's structured data (#71): the site's publisher as an `Organization`
 * (#647), the site as a `WebSite`, with its search
 * on the front page, and the page as `page.node` (a `WebPage` by default)
 * with its URL, name, description and language. Pages in other languages
 * are the same site: its `@id` is the site's home in the default language.
 */
function structuredData(
  base: string,
  ctx: Pick<RouteContext, "url" | "lang">,
  meta: Pick<SiteMeta, "languages" | "defaultLanguage" | "siteName"> &
    Partial<Pick<SiteMeta, "sourceRepository">>,
  page: PageMeta,
  url: string,
  image: string | null,
  front: boolean,
): JsonLd {
  const origin = base;
  const home = origin + pathIn("/", ctx.lang, meta);
  // The site's publisher (#647): one node every page names, with the
  // repository the footer links to as `sameAs`, so the name is one entity.
  const repository = meta.sourceRepository ?? "";
  const organization: SchemaNode = {
    "@type": "Organization",
    "@id": organizationId(origin),
    name: meta.siteName,
    url: home,
    logo: `${origin}/icons/icon-512.png`,
    ...(repository === "" ? {} : { sameAs: [repository] }),
  };
  const site: SchemaNode = {
    "@type": "WebSite",
    "@id": `${origin}/#website`,
    name: meta.siteName,
    url: home,
    inLanguage: meta.languages.map((l) => LANGUAGE_TAGS[l]),
    publisher: { "@id": organizationId(origin) },
    ...(front
      ? {
          potentialAction: {
            "@type": "SearchAction",
            target: `${origin + pathIn(SEARCH_PATH, ctx.lang, meta)}?q={query}`,
            "query-input": "required name=query",
          },
        }
      : {}),
  };
  const node: SchemaNode = {
    "@type": "WebPage",
    ...page.node,
    "@id": url,
    url,
    name: page.title,
    description: page.description,
    inLanguage: LANGUAGE_TAGS[ctx.lang],
    isPartOf: { "@id": `${origin}/#website` },
    ...(image === null ? {} : { image }),
  };
  return { "@context": "https://schema.org", "@graph": [site, node, organization] };
}

/**
 * The page's head and language menu (#107): `hreflang` for every enabled
 * language plus `x-default`, the Atom feed in the page's language (#67),
 * and links to the same page, query included, in each language. No menu when one language is enabled.
 *
 * Search engines (#647): with the `canonicalOrigin` setting set, the page's
 * canonical link, `hreflang`, `og:url` and structured data name the page at
 * that origin whatever address the visitor used, and the page is indexed
 * there only (`indexable`). With it empty, every page stays `noindex` and
 * those links use the request's origin.
 *
 * Its metadata (#71): the description, the share tags (`og:title`,
 * `og:description`, `og:type`, `og:url`, `og:site_name`, `twitter:card`)
 * and the structured data `Document` writes as JSON-LD (`data`). `og:url`
 * is the page's own address in its language, without the query (the
 * canonical link's address).
 *
 * Where the site has cards (`ctx.cards`), the head names the page's preview
 * image (#154): `page.card`, the page's own path under `/og/`, or else the
 * site card `siteCardOf` picks, in the page's language, at the
 * `canonicalOrigin` setting's origin when it is set (#338). Without cards (a
 * preview with no pipeline) there is none, and the Twitter card is the small
 * one.
 */
export function pageLanguages(
  ctx: Pick<RouteContext, "url" | "lang"> & Partial<Pick<RouteContext, "cards">>,
  meta: Pick<SiteMeta, "languages" | "defaultLanguage" | "siteName" | "canonicalOrigin"> &
    Partial<Pick<SiteMeta, "sourceRepository">>,
  page: PageMeta,
): { head: VNode; menu: VNode | null; data: JsonLd } {
  const at = locate(ctx.url.pathname, meta);
  const path = (at.kind === "page" ? at.path : at.location) + ctx.url.search;
  const image =
    ctx.cards === true
      ? cardOrigin(ctx.url, meta) +
        (page.card ?? siteCardPath(siteCardOf(at.kind === "page" ? at.path : "/"), ctx.lang))
      : null;
  // The canonical origin when it is set, so every address of the site names one page.
  const base = siteBase(ctx.url, meta);
  const url = base + ctx.url.pathname;
  const front = at.kind === "page" && at.path === "/";
  const head = (
    <>
      {siteHead(alternates(path, base, meta), indexable(ctx.url, meta, page))}
      {page.index === false || meta.canonicalOrigin === "" ? null : (
        <link rel="canonical" href={url} />
      )}
      <link
        rel="alternate"
        type="application/atom+xml"
        title={translator(ctx.lang)("changes.filter.wave_formed")}
        href={pathIn(FEED_PATH, ctx.lang, meta)}
      />
      <meta name="description" content={page.description} />
      {image === null ? <meta name="twitter:card" content="summary" /> : cardHead(image)}
      <meta property="og:title" content={page.title} />
      <meta property="og:description" content={page.description} />
      <meta property="og:type" content={page.type ?? "website"} />
      <meta property="og:url" content={url} />
      <meta property="og:site_name" content={meta.siteName} />
    </>
  );
  const data = structuredData(base, ctx, meta, page, url, image, front);
  if (meta.languages.length < 2) return { head, menu: null, data };
  const t = translator(ctx.lang);
  const menu = (
    <LanguageMenu
      label={t("language.menu", { language: LANGUAGE_NAMES[ctx.lang] })}
      links={meta.languages.map((lang) => ({
        href: pathIn(path, lang, meta),
        lang: LANGUAGE_TAGS[lang],
        name: LANGUAGE_NAMES[lang],
        current: lang === ctx.lang,
      }))}
    />
  );
  return { head, menu, data };
}
