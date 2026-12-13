/**
 * A source's own headline as a topic's name. An echo's title is what
 * its source printed, and a social post's "title" is the whole post: often a
 * sentence or two with the link pasted after it. As a name that reads badly
 * on every page, so the name is the title with its links taken out, cut at a
 * word to at most `HEADLINE_MAX` characters. The echo's stored title is left
 * as the source wrote it; the site's pages show it without its links too
 * (`apps/web/src/core/pages/echo-title.ts`), uncut.
 */

/**
 * The most characters (code points) a source's headline shows as a name.
 * A display limit like the model's title limit in `@bd/contracts`, not a
 * rule of the pipeline, so it is not a setting.
 */
export const HEADLINE_MAX = 100;

/** A link as a post pastes it: a scheme or `www.`, up to the next space. */
const LINK = /(?:\bhttps?:\/\/|\bwww\.)\S+/giu;

/** Separators left dangling at the end once a link is gone ("Title - ", "Title: "). */
const TRAILING = /[\s\-–—:|·•>»→]+$/u;

/**
 * The name made of a source's title. A title that is only a link keeps its
 * text (cut), since a name is never empty.
 */
export function headlineText(title: string): string {
  const bare = title.replace(LINK, " ").replace(/\s+/gu, " ").trim().replace(TRAILING, "").trim();
  return cut(bare === "" ? title.trim() : bare);
}

function cut(text: string): string {
  const chars = [...text];
  if (chars.length <= HEADLINE_MAX) return text;
  const head = chars.slice(0, HEADLINE_MAX - 1).join("");
  // Cut at the last space when there is one in the second half; a title in a
  // language without spaces is cut where it reaches the limit.
  const space = head.lastIndexOf(" ");
  const kept = space >= head.length / 2 ? head.slice(0, space) : head;
  return `${kept.replace(TRAILING, "").replace(/[,;.]+$/u, "")}…`;
}
