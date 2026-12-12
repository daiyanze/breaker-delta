import { describe, expect, test } from "bun:test";
import paperCss from "../patterns/EditionPaper/EditionPaper.css" with { type: "text" };
import standCss from "../patterns/Newsstand/Newsstand.css" with { type: "text" };
import nextCss from "../patterns/NextEdition/NextEdition.css" with { type: "text" };
import {
  EDITION_PAPER,
  NEWSSTAND_CAT,
  NEWSSTAND_PAPERS,
  size,
  TWO_COLUMNS_FROM,
} from "../tokens/index.ts";
import { type CssBlock, cssRules, normalize, parseCss } from "./css.ts";
import { uiCss } from "./index.ts";
import { catCss, catRoom, PAPERS_GAP, papersCss, ROOF_GAP } from "./papers.ts";

// The newsstand's styles (#116) that its markup tests cannot see. That no
// two papers' boxes meet is also measured in a browser (the PR).

const DESKTOP = [normalize(`(min-width: ${TWO_COLUMNS_FROM})`)];
const sheet = (css: string) => cssRules(parseCss(css));
const decl = (css: string, selector: string, media: string[] = []) =>
  Object.fromEntries(
    sheet(css).find((r) => r.selector === selector && r.media.join() === media.join())
      ?.declarations ?? [],
  );

/** The width `n` papers side by side take, the gap between each two. */
const papersWidth = (n: number, paper: string) => {
  const gap = Number.parseFloat(size(PAPERS_GAP));
  return Array.from({ length: n }, () => Number.parseFloat(paper)).reduce((a, b) => a + gap + b);
};

/** How many of 12 papers `papersCss()` shows in a row `width` wide. */
function shown(width: number, desktop: boolean): number {
  const root = parseCss(papersCss());
  const queries = (b: CssBlock): CssBlock[] =>
    b.children.filter((c) => c.prelude.startsWith("@container papers "));
  const media = root.children.filter((c) => c.prelude.startsWith("@media "));
  const active = [...queries(root), ...(desktop ? media.flatMap(queries) : [])];
  let count = NEWSSTAND_PAPERS;
  for (const q of active) {
    const limit = Number(/\(width < ([\d.]+)px\)/.exec(q.prelude)?.[1]);
    const [rule] = q.children;
    const from = Number(
      /^\.Newsstand-paper:nth-child\(n \+ (\d+)\)$/.exec(rule?.prelude ?? "")?.[1],
    );
    expect(rule?.declarations).toEqual([["display", "none"]]);
    if (width < limit) count = Math.min(count, from - 1);
  }
  return count;
}

describe("how many papers show", () => {
  test("as many of the newest as fit with their gaps, one more from the exact width on", () => {
    for (const [desktop, width] of [
      [false, EDITION_PAPER.phoneWidth],
      [true, EDITION_PAPER.width],
    ] as const) {
      for (let n = 1; n < NEWSSTAND_PAPERS; n++) {
        const next = papersWidth(n + 1, width);
        expect([shown(next - 0.01, desktop), shown(next, desktop)]).toEqual([n, n + 1]);
      }
      expect(shown(5000, desktop)).toBe(NEWSSTAND_PAPERS);
    }
  });

  test("never too many for the row, at any width; always one", () => {
    for (let width = 0; width < 1300; width += 1) {
      for (const desktop of [false, true]) {
        const paper = desktop ? EDITION_PAPER.width : EDITION_PAPER.phoneWidth;
        const n = shown(width, desktop);
        if (n > 1) expect(papersWidth(n, paper)).toBeLessThanOrEqual(width);
        expect(n).toBeGreaterThanOrEqual(1);
      }
    }
  });

  test("in the sheet, in the patterns layer, after the components", () => {
    expect(uiCss().trimEnd()).toEndWith(`@layer patterns {\n${papersCss()}\n}`);
  });

  test("the row they ask about: newest at the right, papers that neither shrink nor wrap", () => {
    expect(decl(standCss, ".Newsstand-papers")).toMatchObject({
      container: "papers / inline-size",
      display: "flex",
      "flex-direction": "row-reverse",
      gap: `var(--${PAPERS_GAP})`,
      "min-width": "0",
    });
    expect(decl(standCss, ".Newsstand-papers")["flex-wrap"]).toBeUndefined();
    expect(decl(standCss, ".Newsstand-paper")).toEqual({ flex: "none" });
  });
});

describe("a paper", () => {
  test("hovered it rises, selected it is sun, risen and turned (EditionPaper README)", () => {
    expect(decl(paperCss, ".EditionPaper-sheet")).toMatchObject({
      border: "var(--edition-paper-border) solid var(--ink)",
      background: "var(--paper)",
      "box-shadow": "var(--shadow-paper)",
      width: "var(--edition-paper-phone-width)",
      height: "var(--edition-paper-phone-height)",
    });
    expect(decl(paperCss, ".EditionPaper-sheet", DESKTOP)).toMatchObject({
      width: "var(--edition-paper-width)",
      height: "var(--edition-paper-height)",
    });
    expect(decl(paperCss, ".EditionPaper:hover .EditionPaper-sheet")).toEqual({
      transform: "translateY(var(--edition-paper-lift))",
    });
    expect(decl(paperCss, ".EditionPaper[aria-current] .EditionPaper-sheet")).toEqual({
      "border-color": "var(--on-sun)",
      background: "var(--sun)",
      color: "var(--on-sun)",
      "box-shadow": "var(--shadow-picked)",
      transform:
        "translateY(var(--edition-paper-picked-lift)) rotate(var(--edition-paper-picked-tilt))",
    });
  });

  test("bars in the paper's ink, red for a wave formed that day, the light red on sun", () => {
    expect(decl(paperCss, ".EditionPaper-bar").fill).toBe("currentColor");
    expect(decl(paperCss, ".EditionPaper-bar[data-formed]")).toEqual({ fill: "var(--red)" });
    expect(decl(paperCss, ".EditionPaper[aria-current] .EditionPaper-bar")).toEqual({
      "color-scheme": "light",
    });
  });

  test("it moves only when motion is allowed, and nothing else of the stand does", () => {
    const moving = [paperCss, standCss, nextCss]
      .flatMap(sheet)
      .filter((r) => r.declarations.some(([p]) => /^(animation|transition)/.test(p)));
    expect(moving.map((r) => [r.selector, r.media.join()])).toEqual([
      [".EditionPaper-sheet", normalize("(prefers-reduced-motion: no-preference)")],
    ]);
  });
});

test("the sign is italic, and upright at the CJK weight", () => {
  expect(decl(standCss, ".Newsstand-sign")["font-style"]).toBe("italic");
  const cjk = sheet(standCss).find(
    (r) => r.selector.includes(".Newsstand-sign") && r.selector.includes(":lang(zh)"),
  );
  expect(Object.fromEntries(cjk?.declarations ?? [])).toEqual({
    "font-style": "normal",
    "font-weight": "var(--cjk-emphasis-weight)",
  });
});

test("the way back lies over the awning, so its focus ring is whole", () => {
  expect(decl(standCss, ".Newsstand-back").position).toBe("relative");
  expect(decl(standCss, ".Newsstand-awning").position).toBeUndefined();
});

test("the roof is one row that never wraps, as tall as the cat", () => {
  const roof = decl(standCss, ".Newsstand-roof");
  expect(roof).toMatchObject({ display: "flex", "min-height": "var(--newsstand-roof)" });
  expect(roof["flex-wrap"]).toBeUndefined();
});

test("the next edition is a dashed ghost paper on phones, a bundle on desktop", () => {
  const ghost = decl(nextCss, ".NextEdition");
  expect(ghost.border).toBe("var(--rule-dashed) dashed var(--ink-2)");
  expect([ghost.background, ghost["box-shadow"]]).toEqual([undefined, undefined]);
  expect(decl(nextCss, ".NextEdition-bundle")).toEqual({ display: "none" });
  expect(decl(nextCss, ".NextEdition", DESKTOP)).toMatchObject({
    border: "var(--rule-dashed) solid var(--ink)",
    background: "var(--paper)",
  });
});

describe("the cat on the roof (issue 118)", () => {
  /** Whether `catCss()` draws the cat in a room `width` wide. */
  function drawn(width: number, desktop: boolean): boolean {
    const root = parseCss(catCss());
    const queries = (b: CssBlock): CssBlock[] =>
      b.children.filter((c) => c.prelude.startsWith("@container newsstand-cat "));
    const media = root.children.filter((c) => c.prelude.startsWith("@media "));
    const active = [...queries(root), ...(desktop ? media.flatMap(queries) : [])];
    expect(active).toHaveLength(desktop ? 2 : 1);
    return !active.some((q) => {
      const [rule] = q.children;
      expect(rule?.prelude).toBe(".NewsstandCat");
      expect(rule?.declarations).toEqual([["display", "none"]]);
      return width < Number(/\(width < ([\d.]+)px\)/.exec(q.prelude)?.[1]);
    });
  }

  test("drawn whole where its room holds it and the roof's gap, and not at all where it does not", () => {
    for (const desktop of [false, true]) {
      const room = catRoom(desktop);
      expect(room).toBe(
        Number.parseFloat(NEWSSTAND_CAT.width) + Number.parseFloat(size(ROOF_GAP[desktop ? 1 : 0])),
      );
      expect([drawn(room - 0.01, desktop), drawn(room, desktop), drawn(5000, desktop)]).toEqual([
        false,
        true,
        true,
      ]);
    }
  });

  test("the gap it counts is the roof's, and its room takes the flex gap back", () => {
    const [phone, wide] = ROOF_GAP;
    expect(decl(standCss, ".Newsstand-roof").gap).toBe(`var(--${phone})`);
    expect(decl(standCss, ".Newsstand-roof", DESKTOP).gap).toBe(`var(--${wide})`);
    expect(decl(standCss, ".Newsstand-cat")).toMatchObject({
      container: "newsstand-cat / inline-size",
      flex: "1 1 0",
      "min-width": "0",
      "margin-inline-start": `calc(-1 * var(--${phone}))`,
    });
    expect(decl(standCss, ".Newsstand-cat", DESKTOP)["margin-inline-start"]).toBe(
      `calc(-1 * var(--${wide}))`,
    );
  });

  test("its rule is in the sheet with the papers'", () => {
    expect(papersCss()).toStartWith(catCss());
  });
});

test("the stand is its own stacking context, so its papers stay under a menu from the header", () => {
  // The papers' z-index is 1, as the sections menu's is, and the stand comes
  // later in the page: without the stand's own context they covered the menu.
  expect(decl(standCss, ".Newsstand-papers")["z-index"]).toBe("1");
  expect(decl(standCss, ".Newsstand").isolation).toBe("isolate");
});
