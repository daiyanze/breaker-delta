/**
 * The docs' pages (ADR 0028, section 3): parsed from the Markdown in
 * `docs/guide/<lang>/` by `scripts/generate-content.ts` into
 * `content.gen.ts`, so the Worker reads no file and runs no Markdown parser.
 * A page is finished text and links: nothing in it is HTML.
 */
import type { Language } from "@bd/contracts";
import type { TextSection } from "@bd/ui/patterns";
import { PAGES } from "./content.gen.ts";
import { GROUPS, type Group } from "./groups.ts";

export { GROUPS, type Group };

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
  /** Its name in the list of pages, when that is not its title. */
  nav?: string;
  /** The group it is listed in. */
  group: Group;
  /** Its place in its group, lowest first. */
  order: number;
  /** The pages it offers as ways in, as cards under its header (the first page's), by path. */
  cards?: readonly string[];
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

/** A page's name in the list of pages: its `nav`, or its title without the closing full stop. */
export const pageLabel = (p: DocPage): string => p.nav ?? p.title.replace(/[.。]$/u, "");

/**
 * Every page in the list's order, in `lang` (English where untranslated):
 * by group, then by `order` in the group. The order is the English pages'.
 */
export function listedPages(lang: Language, pages: readonly DocPage[] = PAGES): DocPage[] {
  return pages
    .filter((p) => p.lang === DEFAULT_LANGUAGE)
    .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.order - b.order)
    .map((p) => findPage(lang, p.path, pages)?.page ?? p);
}

/** The list of pages in groups, empty groups left out. */
export function pageGroups(
  lang: Language,
  pages: readonly DocPage[] = PAGES,
): { group: Group; pages: DocPage[] }[] {
  const listed = listedPages(lang, pages);
  return GROUPS.map((group) => ({
    group,
    pages: listed.filter((p) => groupOf(p.path, pages) === group),
  })).filter((g) => g.pages.length > 0);
}

/** A page's group is the English page's, so a translation cannot move it. */
function groupOf(path: string, pages: readonly DocPage[]): Group | undefined {
  return pages.find((p) => p.lang === DEFAULT_LANGUAGE && p.path === path)?.group;
}

/** The pages before and after `path` in the list. */
export function neighbours(
  lang: Language,
  path: string,
  pages: readonly DocPage[] = PAGES,
): { prev?: DocPage; next?: DocPage } {
  const listed = listedPages(lang, pages);
  const i = listed.findIndex((p) => p.path === path);
  if (i === -1) return {};
  const prev = listed[i - 1];
  const next = listed[i + 1];
  return { ...(prev === undefined ? {} : { prev }), ...(next === undefined ? {} : { next }) };
}

/** Every page's path, once each: the English pages', which every page has. */
export function allPaths(pages: readonly DocPage[] = PAGES): string[] {
  return pages.filter((p) => p.lang === DEFAULT_LANGUAGE).map((p) => p.path);
}
