/**
 * The docs' pages (ADR 0028, section 3): parsed from the Markdown in
 * `docs/guide/<lang>/` by `scripts/generate-content.ts` into
 * `content.gen.ts`, so the Worker reads no file and runs no Markdown parser.
 * A page is finished text and links: nothing in it is HTML.
 */
import type { Language } from "@bd/contracts";
import type { TextSection } from "@bd/ui/patterns";
import { PAGES } from "./content.gen.ts";

export interface DocPage {
  lang: Language;
  /** The page's path without a language: `/` for `index.md`, `/<slug>` for `<slug>.md`. */
  path: string;
  /** The page's `h1`. */
  title: string;
  /** One sentence beside the title. */
  summary: string;
  /** When the text last changed, `YYYY-MM-DD`. */
  updated: string;
  /** Its label in the masthead's navigation, when it is listed there. */
  nav?: string;
  /** Its place in the navigation, lowest first. */
  order: number;
  /**
   * The text. A link to another page of the docs is its path without a
   * language (`/install`), put in the reader's language when it is rendered;
   * any other link is absolute.
   */
  sections: readonly TextSection[];
}

export const DEFAULT_LANGUAGE: Language = "en";

/** The page at `path` in `lang`; an untranslated page is the English one, marked so. */
export function findPage(
  lang: Language,
  path: string,
  pages: readonly DocPage[] = PAGES,
): { page: DocPage; translated: boolean } | null {
  const own = pages.find((p) => p.lang === lang && p.path === path);
  if (own !== undefined) return { page: own, translated: true };
  const english = pages.find((p) => p.lang === DEFAULT_LANGUAGE && p.path === path);
  return english === undefined ? null : { page: english, translated: lang === DEFAULT_LANGUAGE };
}

/** The pages the masthead lists, in order, in `lang` (English where untranslated). */
export function navPages(lang: Language, pages: readonly DocPage[] = PAGES): DocPage[] {
  return pages
    .filter((p) => p.lang === DEFAULT_LANGUAGE && p.nav !== undefined)
    .sort((a, b) => a.order - b.order)
    .map((p) => findPage(lang, p.path, pages)?.page ?? p);
}

/** Every page's path, once each: the English pages', which every page has. */
export function allPaths(pages: readonly DocPage[] = PAGES): string[] {
  return pages.filter((p) => p.lang === DEFAULT_LANGUAGE).map((p) => p.path);
}
