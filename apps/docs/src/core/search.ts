/**
 * Search over the docs (ADR 0028, amendment of 2026-12-13): the pages are
 * in the Worker already (`content.gen.ts`), so the search page looks
 * through them on each request. No index to build, no script, no other
 * service; a search is a page at `/search?q=`, so it can be shared.
 *
 * A section matches when every word of the query is in the page's name, the
 * section's heading or its text, case ignored; the words are split on
 * spaces, so Chinese and Japanese match as written. Sections whose heading
 * or page name holds a word come first, then the list's order.
 */
import type { Language } from "@bd/contracts";
import type { DocsResult, TextBlock, TextLine } from "@bd/ui/patterns";
import { PAGES } from "./content.gen.ts";
import { type DocPage, listedPages, pageLabel } from "./content.ts";
import { pathIn } from "./languages.ts";

/** The search page's path, without a language. */
export const SEARCH_PATH = "/search";

/** The most results a search shows. */
export const MOST_RESULTS = 30;

/** The most words of a query that count; the rest are left out. */
const MOST_WORDS = 8;

/** Characters of text shown before the first matched word. */
const BEFORE = 40;
/** Characters of text shown in all. */
const SHOWN = 160;

const lineText = (l: TextLine): string =>
  typeof l === "string" ? l : l.map((p) => (typeof p === "string" ? p : p.text)).join("");

/** A block's words as plain text. */
export function blockText(b: TextBlock): string {
  if (typeof b === "object" && !Array.isArray(b)) {
    if ("list" in b) return b.list.map(lineText).join(" ");
    if ("code" in b) return b.code.replace(/\s+/g, " ");
    if ("note" in b) return b.note.map(lineText).join(" ");
    if ("table" in b) return [...b.table.head, ...b.table.rows.flat()].map(lineText).join(" ");
  }
  return lineText(b as TextLine);
}

/** The query's words, lower case, at most `MOST_WORDS`. */
export function wordsOf(query: string): string[] {
  return query.toLowerCase().split(/\s+/u).filter(Boolean).slice(0, MOST_WORDS);
}

/** A line of `text` around the first of `words`, each of them marked. */
export function snippet(text: string, words: readonly string[]): DocsResult["text"] {
  const lower = text.toLowerCase();
  const first = Math.min(
    ...words.map((w) => lower.indexOf(w)).filter((i) => i >= 0),
    Number.POSITIVE_INFINITY,
  );
  const from = first === Number.POSITIVE_INFINITY ? 0 : Math.max(0, first - BEFORE);
  const to = Math.min(text.length, from + SHOWN);
  const parts: (string | { mark: string })[] = [];
  const shown = text.slice(from, to);
  const shownLower = shown.toLowerCase();
  let at = 0;
  while (at < shown.length) {
    let next = -1;
    let word = "";
    for (const w of words) {
      const i = shownLower.indexOf(w, at);
      if (i >= 0 && (next === -1 || i < next || (i === next && w.length > word.length))) {
        next = i;
        word = w;
      }
    }
    if (next === -1) {
      parts.push(shown.slice(at));
      break;
    }
    if (next > at) parts.push(shown.slice(at, next));
    parts.push({ mark: shown.slice(next, next + word.length) });
    at = next + word.length;
  }
  if (from > 0) parts.unshift("…");
  if (to < text.length) parts.push("…");
  return parts;
}

/** The sections of the docs in `lang` (English where untranslated) that match `query`. */
export function searchDocs(
  lang: Language,
  query: string,
  pages: readonly DocPage[] = PAGES,
): DocsResult[] {
  const words = wordsOf(query);
  if (words.length === 0) return [];
  const found: { result: DocsResult; score: number; place: number }[] = [];
  for (const page of listedPages(lang, pages)) {
    const name = pageLabel(page);
    const units = [
      { heading: undefined, id: undefined, text: `${page.title} ${page.summary}` },
      ...page.sections.map((s) => ({
        heading: s.heading,
        id: s.id,
        text: s.body.map(blockText).join(" "),
      })),
    ];
    for (const u of units) {
      const title = `${name} ${u.heading ?? ""}`.toLowerCase();
      const text = u.text.toLowerCase();
      if (!words.every((w) => title.includes(w) || text.includes(w))) continue;
      const score = words.filter((w) => title.includes(w)).length;
      found.push({
        result: {
          href: pathIn(page.path, lang) + (u.id === undefined ? "" : `#${u.id}`),
          page: name,
          ...(u.heading === undefined ? {} : { section: u.heading }),
          text: snippet(u.text, words),
        },
        score,
        place: found.length,
      });
    }
  }
  return found
    .sort((a, b) => b.score - a.score || a.place - b.place)
    .slice(0, MOST_RESULTS)
    .map((f) => f.result);
}
