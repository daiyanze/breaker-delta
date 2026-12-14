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
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { PAGES } from "./content.gen.ts";
import { type DocPage, findPage, neighbours, pageGroups, pageLabel } from "./content.ts";
import { alternates, LANGUAGES, pathIn } from "./languages.ts";
import { SEARCH_PATH, searchDocs } from "./search.ts";
import { LANGUAGE_NAMES, LOCAL_NAMES, t } from "./strings.ts";

/** The product's name, the wordmark, in every language. */
export const NAME = "Breaker Delta";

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

/** The document around a `DocsPage`: the head, the masthead, the list of pages and the search box. */
function frame(
  lang: Language,
  path: string,
  title: string,
  origin: string,
  pages: readonly DocPage[],
  own: Own,
  query?: string,
): VNode {
  const groups = pageGroups(lang, pages);
  return (
    <Document
      lang={lang}
      title={title}
      skip={t(lang, "skip.main")}
      head={
        <>
          <meta name="robots" content="noindex" />
          <link rel="canonical" href={origin + pathIn(path, lang)} />
          {ICON_LINKS.map((link) => (
            <link key={link.href} {...link} />
          ))}
          {alternates(path, origin).map((l) => (
            <link key={l.hreflang} rel="alternate" hreflang={l.hreflang} href={l.href} />
          ))}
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
