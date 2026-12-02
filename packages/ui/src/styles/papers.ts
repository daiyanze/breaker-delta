/**
 * How many papers stand on the newsstand (#116): as many of the newest as
 * fit side by side in the row with the gap between them, so no paper ever
 * lies on another; the oldest are left out (`display: none`, so they are
 * not in the tab order either). A container query cannot read a variable,
 * so the widths are worked out here from the tokens: `n` papers need `n`
 * widths and `n - 1` gaps.
 *
 * The papers are newest first in the page (`Newsstand.tsx`). The phone
 * paper's rules hold at every width: the desktop paper is wider, so a row
 * too narrow for `n` of the small ones is too narrow for `n` of the wide.
 *
 * The same holds for the cat on the roof (#118): it is drawn only where the
 * room the sign and the way back leave (`.Newsstand-cat`) holds all of it,
 * never cut and never over the sign. Where the room is narrower, it is
 * left out (`display: none`).
 */
import {
  EDITION_PAPER,
  NEWSSTAND_CAT,
  NEWSSTAND_PAPERS,
  type SpaceToken,
  size,
  TWO_COLUMNS_FROM,
} from "../tokens/index.ts";

/** The gap between papers: `space-3`, "报纸之间" in its usage. */
export const PAPERS_GAP: SpaceToken = "space-3";

const px = (value: string) => Number.parseFloat(value);

/** The row width `count` papers of `width` need. */
const papersWidth = (count: number, width: string): number =>
  count * px(width) + (count - 1) * px(size(PAPERS_GAP));

function hide(width: string): string {
  const counts = Array.from({ length: NEWSSTAND_PAPERS - 1 }, (_, i) => NEWSSTAND_PAPERS - i);
  return counts
    .map(
      (n) =>
        `@container papers (width < ${papersWidth(n, width)}px) { .Newsstand-paper:nth-child(n + ${n}) { display: none; } }`,
    )
    .join("\n");
}

/** The roof's gap between the sign, the way back and the cat, on phones and from two columns on. */
export const ROOF_GAP: readonly [SpaceToken, SpaceToken] = ["space-3", "space-5"];

/** The room the cat needs: its width and the roof's gap before it. */
export const catRoom = (desktop: boolean): number =>
  px(NEWSSTAND_CAT.width) + px(size(ROOF_GAP[desktop ? 1 : 0]));

const leaveCat = (desktop: boolean) =>
  `@container newsstand-cat (width < ${catRoom(desktop)}px) { .NewsstandCat { display: none; } }`;

/** The cat, only where its room on the roof holds it whole. */
export const catCss = (): string =>
  [leaveCat(false), `@media (min-width: ${TWO_COLUMNS_FROM}) {\n${leaveCat(true)}\n}`].join("\n");

export function papersCss(): string {
  return [
    catCss(),
    hide(EDITION_PAPER.phoneWidth),
    `@media (min-width: ${TWO_COLUMNS_FROM}) {\n${hide(EDITION_PAPER.width)}\n}`,
  ].join("\n");
}
