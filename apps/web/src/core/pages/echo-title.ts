/**
 * An echo's title as a page shows it. A social post's "title" is the whole
 * post, often with its link pasted after the text; the box it sits in is
 * already the link to the echo, so the page shows the text without the link
 * (owner, 2026-12-13). The read contracts keep the title word for word, so
 * the API still gives it as the source published it; this is display only.
 * The link pattern is the one `@bd/queries` uses for a topic's source
 * headline (`packages/queries/src/headline.ts`), which a page cannot import.
 */
import type { OriginalText } from "@bd/contracts";

/** A link as a post pastes it: a scheme or `www.`, up to the next space. */
const LINK = /(?:\bhttps?:\/\/|\bwww\.)\S+/giu;

/** Separators left dangling at the end once a link is gone ("Title - ", "Title: "). */
const TRAILING = /[\s\-–—:|·•>»→]+$/u;

/** The title's text with its links taken out; a title that is only a link is kept as it is. */
export function plainTitleText(text: string): string {
  const bare = text.replace(LINK, " ").replace(/\s+/gu, " ").trim().replace(TRAILING, "").trim();
  return bare === "" ? text : bare;
}

/** The echo's title, in its own language, as the page shows it. */
export function plainTitle(title: OriginalText): OriginalText {
  return { lang: title.lang, text: plainTitleText(title.text) };
}
