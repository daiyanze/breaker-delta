/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { renderDocument } from "../../runtime/index.ts";
import { barLength, EditionPaper, type EditionPaperProps } from "./EditionPaper.tsx";

const paper: EditionPaperProps = {
  href: "/edition/20261119T0500",
  label: "Open the 14:00 edition, 16 up",
  time: "14:00",
  heights: [196, 181, 171],
  formed: false,
  up: "16 up",
};

const html = (over: Partial<EditionPaperProps> = {}) =>
  renderDocument(<EditionPaper {...paper} {...over} />);
const bars = (out: string) =>
  [...out.matchAll(/<rect width="([\d.]+)%"/g)].map((m) => Number(m[1]));

describe("the small paper", () => {
  test("a link named for what it opens, with the time and the waves up", () => {
    expect(html()).toContain(
      '<a class="EditionPaper" href="/edition/20261119T0500" aria-label="Open the 14:00 edition, 16 up"><span class="EditionPaper-sheet"><span class="EditionPaper-time">14:00</span><svg',
    );
    expect(html()).toContain('<span class="EditionPaper-up">16 up</span></span></a>');
  });

  test("a bar is the wave's height ÷ 2, in percent, and never past the paper", () => {
    expect(bars(html())).toEqual([98, 90.5, 85.5]);
    expect([0, 1, 163.37, 200, 260].map(barLength)).toEqual([0, 0.5, 81.69, 100, 100]);
  });

  test("three bars at most, fewer with fewer waves, none with none", () => {
    expect(bars(html({ heights: [190, 180, 170, 160] }))).toEqual([95, 90, 85]);
    expect(bars(html({ heights: [20] }))).toEqual([10]);
    expect(bars(html({ heights: [] }))).toEqual([]);
  });

  test("only the first bar is marked when the tallest wave formed that day", () => {
    expect(html()).not.toContain("data-formed");
    expect(html({ formed: true }).match(/data-formed/g)).toHaveLength(1);
    expect(html({ formed: true })).toContain('data-bar="1" data-formed aria-hidden');
  });

  test("the selected paper is the current one", () => {
    expect(html()).not.toContain("aria-current");
    expect(html({ current: true })).toContain('aria-current="true"');
  });
});
