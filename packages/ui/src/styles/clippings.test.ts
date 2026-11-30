import { describe, expect, test } from "bun:test";
import { TWO_COLUMNS_FROM } from "../tokens/index.ts";
import { cssRules, cssValue, normalize, parseCss } from "./css.ts";
import { uiCss } from "./index.ts";

// #128: the clippings and the related waves, as the stylesheet sets them.
const rules = cssRules(parseCss(uiCss()));
const WIDE = normalize(`(min-width: ${TWO_COLUMNS_FROM})`);

/** The last value `selector` gives `property`, under exactly this media query. */
function value(selector: string, property: string, media = ""): string | undefined {
  return rules
    .filter((r) => r.selector === selector && r.media.join() === normalize(media))
    .map((r) => cssValue(r, property))
    .filter((v) => v !== undefined)
    .at(-1);
}

describe("a clipping", () => {
  test("its shadow turns red on hover, when it is a link", () => {
    expect(value(".Clipping", "box-shadow")).toBe("var(--shadow-clip)");
    expect(value("a.Clipping:hover", "box-shadow")).toBe("var(--clippings-shadow) var(--red)");
  });

  test("the page's focus ring is the only one: nothing takes it off", () => {
    expect(value(":focus-visible", "outline")).toBe(
      normalize("var(--focus-width) solid var(--blue)"),
    );
    const own = rules.filter((r) => /\.(Clipping|RelatedWaves)/.test(r.selector));
    expect(own.some((r) => r.declarations.some(([p]) => p.startsWith("outline")))).toBe(false);
  });

  test("its headline is clip-headline at every width, its padding a card's", () => {
    expect(value(".Clipping-title", "font-size")).toBe("var(--type-clip-headline-size)");
    expect(value(".Clipping-title", "font-size", WIDE)).toBeUndefined();
    expect(value(".Clipping", "padding")).toBe("var(--space-4)");
    expect(value(".Clipping", "padding", WIDE)).toBe("var(--space-5)");
  });
});

describe("the list of clippings", () => {
  test("two columns at most, one where two do not fit; a clipping is never split", () => {
    expect(value(".Clippings-list", "columns")).toBe(normalize("2 var(--clippings-column)"));
    expect(value(".Clippings-item", "break-inside")).toBe("avoid");
  });

  test("odd ones lean one way, even ones the other", () => {
    expect(value(".Clippings-item:nth-child(odd) > .Clipping", "rotate")).toBe(
      "var(--clippings-odd)",
    );
    expect(value(".Clippings-item:nth-child(even) > .Clipping", "rotate")).toBe(
      "var(--clippings-even)",
    );
  });

  test("the button shows one of its two texts, by whether the rest is open", () => {
    expect(value(".Clippings-fewer", "display")).toBe("none");
    expect(value(".Clippings-rest[open] .Clippings-more", "display")).toBe("none");
    expect(value(".Clippings-rest[open] .Clippings-fewer", "display")).toBe("inline");
  });

  test("the button is as wide as the page on phones, as its text from the breakpoint", () => {
    expect(value(".Clippings-all", "inline-size")).toBe("100%");
    expect(value(".Clippings-all", "inline-size", WIDE)).toBe("auto");
  });
});

describe("the related waves", () => {
  test("rows on phones, the second tier's size; columns from the breakpoint, the third's", () => {
    expect(value(".RelatedWaves", "flex-direction")).toBe("column");
    expect(value(".RelatedWaves", "flex-flow", WIDE)).toBe(normalize("row wrap"));
    expect(value(".RelatedWaves-wave", "flex", WIDE)).toBe(normalize("1 1 var(--related-column)"));
    const title = ".RelatedWaves-title";
    expect(value(title, "--headline-base")).toBe("var(--headline-second-phone-base)");
    expect(value(title, "--headline-base", WIDE)).toBe("var(--headline-third-base)");
  });

  test("a headline's tracking is its tier's style, and none in Chinese and Japanese", () => {
    const title = ".RelatedWaves-title";
    expect(value(title, "letter-spacing")).toBe("var(--type-headline-2-tracking)");
    expect(value(title, "letter-spacing", WIDE)).toBe("var(--type-headline-3-tracking)");
    for (const lang of ["zh", "ja"]) {
      const rule = rules.find((r) => r.selector.includes(`${title} > :lang(${lang})`));
      expect(rule?.media).toEqual([]);
      expect(rule && cssValue(rule, "letter-spacing")).toBe("var(--cjk-title-tracking)");
    }
  });

  test("on phones only the first rule is heavy; from the breakpoint every one is", () => {
    const later = ".RelatedWaves-wave:not(:first-child)";
    expect(value(".RelatedWaves-wave", "border-top")).toBe(
      normalize("var(--rule-heavy) solid var(--ink)"),
    );
    expect(value(later, "border-top-width")).toBe("var(--rule-thin)");
    expect(value(later, "border-top-width", WIDE)).toBe("var(--rule-heavy)");
  });

  test("a number is red only for a wave formed today", () => {
    expect(value(".RelatedWaves-number", "color")).toBe("var(--ink)");
    expect(value(".RelatedWaves-new", "color")).toBe("var(--red)");
  });

  test("the three components add no motion of their own", () => {
    const own = rules.filter((r) => /\.(Clipping|RelatedWaves)/.test(r.selector));
    const moving = own.filter((r) =>
      r.declarations.some(([p]) => /^(animation|transition)/.test(p)),
    );
    expect(moving).toEqual([]);
  });
});
