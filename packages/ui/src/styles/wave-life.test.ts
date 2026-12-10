import { describe, expect, test } from "bun:test";
import { TWO_COLUMNS_FROM } from "../tokens/index.ts";
import { cssRules, cssValue, normalize, parseCss } from "./css.ts";
import { uiCss } from "./index.ts";

// #126: the life of a wave, as the stylesheet sets it.
const rules = cssRules(parseCss(uiCss()));
const WIDE = normalize(`(min-width: ${TWO_COLUMNS_FROM})`);
const MOTION = normalize("(prefers-reduced-motion: no-preference)");

/** The last value `selector` gives `property`, under exactly this media query. */
function value(selector: string, property: string, media = ""): string | undefined {
  return rules
    .filter((r) => r.selector === selector && r.media.join() === normalize(media))
    .map((r) => cssValue(r, property))
    .filter((v) => v !== undefined)
    .at(-1);
}

describe("the labels over the plot", () => {
  test("one row of equal columns, as many as the layout counts, that text cannot widen", () => {
    expect(value(".WaveLife-labels", "display", WIDE)).toBe("grid");
    // The numbers are `life.ts`'s: `WaveLife.test.tsx` compares them.
    expect(value(".WaveLife-labels", "grid-template-columns", WIDE)).toBe(
      normalize("repeat(20, minmax(0, 1fr))"),
    );
    expect(value(".WaveLife-block", "grid-area")).toBe(normalize("1 / 1 / auto / span 4"));
    expect(value(".WaveLife-block", "min-width")).toBe("0");
    expect(value(".WaveLife-labels", "align-items", WIDE)).toBe("end");
  });

  test("a block keeps clear of the next one, and its text wraps", () => {
    expect(value(".WaveLife-block", "padding-inline")).toBe("var(--space-2)");
    const nowrap = rules.filter(
      (r) => r.selector.includes("WaveLife") && cssValue(r, "white-space") !== undefined,
    );
    expect(nowrap).toEqual([]);
  });
});

describe("on phones the moments are a list under the chart", () => {
  test("no labels and no leaders there; the list in the flow", () => {
    expect(value(".WaveLife-labels", "display")).toBe("none");
    expect(value(".WaveLife-leader", "display")).toBe("none");
    expect(value(".WaveLife-leader", "display", WIDE)).toBe("inline");
    expect(value(".WaveLife-list", "position")).toBeUndefined();
    expect(value(".WaveLife-list", "clip-path")).toBeUndefined();
  });

  test("from the breakpoint the list is clipped, not removed: it is still read out", () => {
    expect(value(".WaveLife-list", "position", WIDE)).toBe("absolute");
    expect(value(".WaveLife-list", "clip-path", WIDE)).toBe(normalize("inset(50%)"));
    expect(value(".WaveLife-list", "display", WIDE)).toBeUndefined();
    expect(value(".WaveLife-list", "visibility", WIDE)).toBeUndefined();
    // Its rows lie one over the other: however many, none is laid out past the section.
    expect(value(".WaveLife-item", "position", WIDE)).toBe("absolute");
    expect(value(".WaveLife-item", "inset", WIDE)).toBe("0");
    expect(value(".WaveLife-item", "position")).toBeUndefined();
  });
});

test("the heading and the table are read out at every width, inside the section's box", () => {
  expect(value(".WaveLife", "position")).toBe("relative");
  for (const selector of [".WaveLife-name", ".WaveLife-table"]) {
    const rule = rules.find(
      (r) => r.selector.split(",").some((s) => s.trim() === selector) && r.media.length === 0,
    );
    expect(rule && cssValue(rule, "position")).toBe("absolute");
    expect(rule && cssValue(rule, "inset")).toBe("0");
    expect(rule && cssValue(rule, "overflow")).toBe("hidden");
    expect(rule && cssValue(rule, "clip-path")).toBe(normalize("inset(50%)"));
  }
});

test("red only for a wave formed today", () => {
  expect(value(".WaveLife", "--wave-life-mark")).toBe("var(--ink)");
  expect(value(".WaveLife[data-today]", "--wave-life-mark")).toBe("var(--red)");
  const own = rules.filter((r) => r.selector.includes("WaveLife"));
  const red = own.filter((r) => r.declarations.some(([, v]) => v.includes("--red")));
  expect(red.map((r) => r.selector)).toEqual([".WaveLife[data-today]"]);
});

test("it moves only when motion is allowed, once", () => {
  const moving = rules.filter(
    (r) =>
      r.selector.includes("WaveLife") &&
      r.declarations.some(([p]) => /^(animation|transition)/.test(p)),
  );
  expect(moving.map((r) => [r.selector, r.media.join()])).toEqual([
    [".WaveLife-plot .WaveLife-area", MOTION],
    [".WaveLife-line", MOTION],
  ]);
  for (const r of moving) expect(cssValue(r, "animation")).not.toContain("infinite");
});

test("Chinese and Japanese labels and list have a weight, not an italic, and break around a day", () => {
  for (const lang of ["zh", "ja"]) {
    const given = (part: string, property: string) =>
      rules
        .filter((r) => r.selector.includes(`.WaveLife-${part}`))
        .filter((r) => r.selector.includes(`:lang(${lang})`))
        .map((r) => cssValue(r, property))
        .filter((v) => v !== undefined);
    for (const part of ["label", "what"]) {
      expect(given(part, "font-style")).toEqual(["normal"]);
      expect(given(part, "font-weight")).toEqual(["var(--cjk-emphasis-weight)"]);
    }
    expect(given("label", "word-break")).toEqual(["keep-all"]);
  }
});

test("the type keeps its size in the stretched plot: no text is in it, and its strokes do not scale", () => {
  expect(value(".WaveLife-plot path", "vector-effect")).toBe("non-scaling-stroke");
  expect(value(".WaveLife-tick-label", "font-size")).toBe("var(--type-label-size)");
  expect(value(".WaveLife-label", "font-size")).toBe("var(--life-label)");
});
