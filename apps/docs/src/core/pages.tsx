/** @jsxImportSource preact */
/**
 * The docs' documents (ADR 0028, section 2): the compact `Masthead` (the
 * wordmark, the pages the masthead lists, the language menu and the theme
 * switch) outside `<main>`, then the page as a `TextPage`. A page not yet
 * translated is the English text under a line saying so, marked `lang="en"`.
 */
import type { Language } from "@bd/contracts";
import {
  LanguageMenu,
  Masthead,
  type TextBlock,
  type TextLine,
  TextPage,
  type TextPart,
  type TextSection,
} from "@bd/ui/patterns";
import { ThemeSwitch } from "@bd/ui/primitives";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { type DocPage, navPages } from "./content.ts";
import { alternates, LANGUAGES, pathIn } from "./languages.ts";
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
        compact
        home={pathIn("/", lang)}
        name={NAME}
        {...(local === undefined ? {} : { localName: local })}
        navLabel={t(lang, "nav.label")}
        sectionsLabel={t(lang, "nav.sections")}
        links={navPages(lang).map((p) => ({
          href: pathIn(p.path, lang),
          label: p.nav ?? p.title,
          current: p.path === path,
        }))}
        tools={
          <>
            <LanguageMenu
              label={t(lang, "language.menu", { language: LANGUAGE_NAMES[lang] })}
              links={LANGUAGES.map((l) => ({
                href: pathIn(path, l),
                lang: l,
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

export function docPage(page: DocPage, lang: Language, translated: boolean, origin: string): VNode {
  const text = (
    <TextPage
      title={page.title}
      summary={page.summary}
      updated={{
        label: t(page.lang, "docs.updated"),
        date: page.updated,
        text: dateIn(page.updated, page.lang),
      }}
      sections={sectionsIn(page.sections, lang)}
    />
  );
  return (
    <Document
      lang={lang}
      title={page.path === "/" ? t(lang, "docs.title") : `${page.title} · ${t(lang, "docs.title")}`}
      skip={t(lang, "skip.main")}
      head={
        <>
          <meta name="robots" content="noindex" />
          <link rel="canonical" href={origin + pathIn(page.path, lang)} />
          {ICON_LINKS.map((link) => (
            <link key={link.href} {...link} />
          ))}
          {alternates(page.path, origin).map((l) => (
            <link key={l.hreflang} rel="alternate" hreflang={l.hreflang} href={l.href} />
          ))}
        </>
      }
    >
      {masthead(lang, page.path)}
      <main class="page" id={MAIN_ID} tabindex={-1}>
        {translated ? (
          text
        ) : (
          <>
            <p>{t(lang, "docs.untranslated")}</p>
            <div lang={page.lang}>{text}</div>
          </>
        )}
      </main>
    </Document>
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
