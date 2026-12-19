/** @jsxImportSource preact */
/**
 * The docs' documents (ADR 0028, section 2, and its amendment of
 * 2026-12-13): the one-row `bar` masthead (the wordmark, the language menu
 * and the theme switch), then the page as a `DocsPage`: every page in groups
 * on the left, the text in the middle, its contents on the right. A page
 * not yet translated is the English text under a line saying so, marked
 * `lang="en"`.
 */
import { LANGUAGE_TAGS, type Language } from "@bd/contracts";
import {
  DocsPage,
  type DocsPageProps,
  LanguageMenu,
  Masthead,
  type TextBlock,
  type TextLine,
  type TextPart,
  type TextSection,
} from "@bd/ui/patterns";
import { ThemeSwitch } from "@bd/ui/primitives";
import { Document, type JsonLd, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { PAGES } from "./content.gen.ts";
import { type DocPage, findPage, neighbours, pageGroups, pageLabel } from "./content.ts";
import { alternates, LANGUAGES, pathIn } from "./languages.ts";
import { LLMS_PATH, markdownPath } from "./markdown.ts";
import { SEARCH_PATH, searchDocs } from "./search.ts";
import { LANGUAGE_NAMES, LOCAL_NAMES, t } from "./strings.ts";

/** The product's name, the wordmark, in every language. */
export const NAME = "Breaker Delta";

/**
 * The docs' own address (#647; `DOCS` in `apps/landing/src/core/links.ts`):
 * search engines index the docs there only, and every page names its
 * address there as canonical. At any other address (`workers.dev`, a
 * preview, local) a page is `noindex`. A constant: the docs are the
 * project's, not an instance's, and have no settings table.
 */
export const DOCS_ORIGIN = "https://docs.breakerdelta.com";

/** What a page tells search engines and link previews beside its title. */
interface Seo {
  description: string;
  /** False for a page no search engine should list (search results). */
  index: boolean;
  /** The day the page was last changed, for its structured data. */
  updated?: string;
}

/** The site's icons, served from `/icons/` (the landing page's `ICON_LINKS`). */
const ICON_LINKS = [
  { rel: "icon", href: "/icons/favicon.svg", type: "image/svg+xml" },
  { rel: "icon", href: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
  { rel: "icon", href: "/icons/favicon-16.png", sizes: "16x16", type: "image/png" },
  { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
  { rel: "manifest", href: "/icons/manifest.webmanifest" },
] as const;

function masthead(lang: Language, path: string): VNode {
  const local = LOCAL_NAMES[lang];
  return (
    <header class="page">
      <Masthead
        bar
        home={pathIn("/", lang)}
        name={NAME}
        {...(local === undefined ? {} : { localName: local })}
        navLabel={t(lang, "nav.label")}
        sectionsLabel={t(lang, "nav.sections")}
        links={[]}
        tools={
          <>
            <LanguageMenu
              label={t(lang, "language.menu", { language: LANGUAGE_NAMES[lang] })}
              links={LANGUAGES.map((l) => ({
                href: pathIn(path, l),
                lang: LANGUAGE_TAGS[l],
                name: LANGUAGE_NAMES[l],
                current: l === lang,
              }))}
            />
            <ThemeSwitch toDark={t(lang, "theme.toDark")} toLight={t(lang, "theme.toLight")} />
          </>
        }
      />
    </header>
  );
}

/** A link to another page of the docs (a path without a language) put in `lang`. */
function inLang(part: TextPart, lang: Language): TextPart {
  if (typeof part === "object" && "href" in part && part.href.startsWith("/")) {
    const [path = "/", hash] = part.href.split("#");
    return { text: part.text, href: pathIn(path, lang) + (hash === undefined ? "" : `#${hash}`) };
  }
  return part;
}

const lineIn = (l: TextLine, lang: Language): TextLine =>
  typeof l === "string" ? l : l.map((p) => inLang(p, lang));

function blockIn(b: TextBlock, lang: Language): TextBlock {
  if (typeof b === "object" && !Array.isArray(b)) {
    if ("list" in b) return { ...b, list: b.list.map((l) => lineIn(l, lang)) };
    if ("code" in b) return b;
    if ("note" in b) return { ...b, note: b.note.map((l) => lineIn(l, lang)) };
    if ("table" in b)
      return {
        table: {
          head: b.table.head.map((l) => lineIn(l, lang)),
          rows: b.table.rows.map((r) => r.map((l) => lineIn(l, lang))),
        },
      };
  }
  return lineIn(b as TextLine, lang);
}

/** The page's sections with its links to other pages in the reader's language. */
export function sectionsIn(sections: readonly TextSection[], lang: Language): TextSection[] {
  return sections.map((s) => ({ ...s, body: s.body.map((b) => blockIn(b, lang)) }));
}

/** `YYYY-MM-DD` as written in `lang`. */
export function dateIn(day: string, lang: Language): string {
  return new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`),
  );
}

export function docPage(
  page: DocPage,
  lang: Language,
  translated: boolean,
  origin: string,
  pages: readonly DocPage[] = PAGES,
): VNode {
  const { prev, next } = neighbours(lang, page.path, pages);
  const step = (p: DocPage, kicker: string) => ({
    href: pathIn(p.path, lang),
    label: pageLabel(p),
    kicker,
  });
  const groups = pageGroups(lang, pages);
  // The ways in are the English page's, so a translation cannot change them.
  const english = pages.find((p) => p.lang === "en" && p.path === page.path);
  const cards = (english?.cards ?? [])
    .map((path) => findPage(lang, path, pages)?.page)
    .filter((p): p is DocPage => p !== undefined)
    // A card says its page's title: "Overview" in the list is "Self-hosting" here.
    .map((p) => ({
      href: pathIn(p.path, lang),
      title: p.title.replace(/[.。]$/u, ""),
      text: p.summary,
    }));
  const group = groups.find((g) => g.pages.some((p) => p.path === page.path))?.group;
  return frame(
    lang,
    page.path,
    page.path === "/" ? t(lang, "docs.title") : `${page.title} · ${t(lang, "docs.title")}`,
    origin,
    pages,
    { description: page.summary, index: true, updated: page.updated },
    {
      title: page.title,
      summary: page.summary,
      ...(group === undefined ? {} : { group: t(lang, `group.${group}`) }),
      updated: {
        label: t(page.lang, "docs.updated"),
        date: page.updated,
        text: dateIn(page.updated, page.lang),
      },
      sections: sectionsIn(page.sections, lang),
      ...(translated ? {} : { notice: t(lang, "docs.untranslated"), textLang: page.lang }),
      ...(cards.length === 0 ? {} : { cards: { label: t(lang, "docs.start"), items: cards } }),
      pager: {
        label: t(lang, "pager.label"),
        ...(prev === undefined ? {} : { prev: step(prev, t(lang, "pager.prev")) }),
        ...(next === undefined ? {} : { next: step(next, t(lang, "pager.next")) }),
      },
    },
  );
}

/** What every page passes to `DocsPage` beside its own: the list, the search box, the words. */
type Own = Omit<DocsPageProps, "nav" | "contents" | "copy" | "steps" | "search">;

/**
 * The page's structured data: the page as a `TechArticle` (a search page as
 * a `SearchResultsPage`), part of the docs as a `WebSite`.
 */
function structuredData(lang: Language, url: string, title: string, seo: Seo): JsonLd {
  const site = {
    "@type": "WebSite",
    "@id": `${DOCS_ORIGIN}/#website`,
    name: t(lang, "docs.title"),
    url: DOCS_ORIGIN + pathIn("/", lang),
    inLanguage: LANGUAGES.map((l) => LANGUAGE_TAGS[l]),
  };
  const page = {
    "@type": seo.index ? "TechArticle" : "SearchResultsPage",
    "@id": url,
    url,
    ...(seo.index ? { headline: title } : { name: title }),
    description: seo.description,
    inLanguage: LANGUAGE_TAGS[lang],
    ...(seo.updated === undefined ? {} : { dateModified: seo.updated }),
    isPartOf: { "@id": `${DOCS_ORIGIN}/#website` },
    publisher: { "@type": "Organization", name: NAME },
  };
  return { "@context": "https://schema.org", "@graph": [site, page] };
}

/**
 * The document around a `DocsPage`: the head, the masthead, the list of
 * pages and the search box. The head (#647): `noindex` unless the page is
 * served at `DOCS_ORIGIN` and may be listed; the canonical link,
 * `hreflang` and `og:url` at `DOCS_ORIGIN`; the description, share tags
 * and structured data.
 */
function frame(
  lang: Language,
  path: string,
  title: string,
  origin: string,
  pages: readonly DocPage[],
  seo: Seo,
  own: Own,
  query?: string,
): VNode {
  const groups = pageGroups(lang, pages);
  const url = DOCS_ORIGIN + pathIn(path, lang);
  return (
    <Document
      lang={lang}
      title={title}
      skip={t(lang, "skip.main")}
      data={structuredData(lang, url, title, seo)}
      head={
        <>
          {seo.index && origin === DOCS_ORIGIN ? null : <meta name="robots" content="noindex" />}
          {seo.index ? <link rel="canonical" href={url} /> : null}
          <meta name="description" content={seo.description} />
          <meta property="og:title" content={title} />
          <meta property="og:description" content={seo.description} />
          <meta property="og:type" content={seo.index && path !== "/" ? "article" : "website"} />
          <meta property="og:url" content={url} />
          <meta property="og:site_name" content={t(lang, "docs.title")} />
          <meta name="twitter:card" content="summary" />
          {ICON_LINKS.map((link) => (
            <link key={link.href} {...link} />
          ))}
          {alternates(path, DOCS_ORIGIN).map((l) => (
            <link key={l.hreflang} rel="alternate" hreflang={l.hreflang} href={l.href} />
          ))}
          {/* For agents (AgentReady AR-READ-06, AR-READ-09): the page as Markdown, and llms.txt. */}
          {seo.index ? (
            <link rel="alternate" type="text/markdown" href={pathIn(markdownPath(path), lang)} />
          ) : null}
          <link rel="alternate" type="text/markdown" title="llms.txt" href={LLMS_PATH} />
        </>
      }
    >
      {masthead(lang, path)}
      <div class="page">
        <DocsPage
          {...own}
          nav={{
            label: t(lang, "pages.label"),
            menu: t(lang, "pages.menu"),
            groups: groups.map((g) => ({
              label: t(lang, `group.${g.group}`),
              links: g.pages.map((p) => ({
                href: pathIn(p.path, lang),
                label: pageLabel(p),
                current: p.path === path,
              })),
            })),
          }}
          search={{
            action: pathIn(SEARCH_PATH, lang),
            label: t(lang, "search.label"),
            button: t(lang, "search.button"),
            ...(query === undefined ? {} : { query }),
          }}
          copy={{
            label: t(lang, "copy.label"),
            copied: t(lang, "copy.copied"),
            failed: t(lang, "copy.failed"),
          }}
          steps={t(lang, "docs.steps")}
          contents={t(lang, "docs.contents")}
        />
      </div>
    </Document>
  );
}

/** The search page: the box with the query, then each matching section of a page. */
export function searchPage(
  lang: Language,
  query: string,
  origin: string,
  pages: readonly DocPage[] = PAGES,
): VNode {
  const found = query.trim() === "" ? [] : searchDocs(lang, query, pages);
  const summary =
    query.trim() === ""
      ? t(lang, "search.prompt")
      : t(lang, "search.count", { count: String(found.length), query: query.trim() });
  return frame(
    lang,
    SEARCH_PATH,
    `${t(lang, "search.title")} · ${t(lang, "docs.title")}`,
    origin,
    pages,
    { description: summary, index: false },
    {
      title: t(lang, "search.title"),
      summary,
      sections: [],
      ...(query.trim() === ""
        ? {}
        : {
            results: {
              label: t(lang, "search.results"),
              empty: t(lang, "search.none"),
              items: found,
            },
          }),
    },
    query,
  );
}

export function notFoundPage(lang: Language): VNode {
  return (
    <Document
      lang={lang}
      title={`${t(lang, "notFound.page")} · ${t(lang, "docs.title")}`}
      skip={t(lang, "skip.main")}
      head={
        <>
          <meta name="robots" content="noindex" />
          {ICON_LINKS.map((link) => (
            <link key={link.href} {...link} />
          ))}
        </>
      }
    >
      {masthead(lang, "/")}
      <main class="page" id={MAIN_ID} tabindex={-1}>
        <h1>{t(lang, "notFound.page")}</h1>
        <p>
          <a href={pathIn("/", lang)}>{t(lang, "notFound.home")}</a>
        </p>
      </main>
    </Document>
  );
}
