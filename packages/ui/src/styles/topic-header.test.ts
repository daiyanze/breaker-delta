import { describe, expect, test } from "bun:test";
import { TWO_COLUMNS_FROM } from "../tokens/index.ts";
import { cssRules, cssValue, normalize, parseCss } from "./css.ts";
import { uiCss } from "./index.ts";

// #125: the topic header and its Copy link button, as the stylesheet sets them.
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

describe("the breadcrumb line", () => {
  test("wraps, the buttons as one item that does not wrap inside", () => {
    expect(value(".TopicHeader-top", "display")).toBe("flex");
    expect(value(".TopicHeader-top", "flex-wrap")).toBe("wrap");
    expect(value(".TopicHeader-actions", "display")).toBe("grid");
    expect(value(".TopicHeader-actions", "grid-auto-flow")).toBe("column");
  });

  test("the two buttons are equally wide on phones (board 04), as wide as their text from the breakpoint", () => {
    expect(value(".TopicHeader-actions", "grid-auto-columns")).toBe(normalize("minmax(0, 1fr)"));
    expect(value(".TopicHeader-actions", "grid-auto-columns", WIDE)).toBe("auto");
  });

  test("Save image is under the two buttons, as wide as both, and only on phones", () => {
    expect(value(".TopicHeader-save", "grid-row")).toBe("2");
    expect(value(".TopicHeader-save", "grid-column")).toBe("1 / span 2");
    expect(value(".TopicHeader-save", "display")).toBe("grid");
    expect(value(".TopicHeader-save", "display", WIDE)).toBe("none");
  });

  test("their side padding on phones is space-3, so the longest label fits half of a 320px phone on one line", () => {
    const button = ".TopicHeader-actions .Button";
    expect(value(button, "padding-inline")).toBe("var(--space-3)");
    expect(value(button, "padding-inline", WIDE)).toBe("var(--space-4)");
  });

  test("the breadcrumb takes the spare width; the group fills its own line on phones only", () => {
    expect(value(".TopicHeader-crumbs", "flex")).toBe("999 1 auto");
    expect(value(".TopicHeader-actions", "flex")).toBe("1 1 auto");
    expect(value(".TopicHeader-actions", "flex-grow", WIDE)).toBe("0");
  });
});

describe("the headline and the height", () => {
  test("the headline in the board's size, up to headline-lead's", () => {
    expect(value(".TopicHeader-title", "font-size")).toBe("var(--topic-title-phone)");
    expect(value(".TopicHeader-title", "font-size", WIDE)).toBe(
      normalize(
        "clamp(var(--topic-title-min), var(--topic-title-fluid), var(--type-headline-lead-size))",
      ),
    );
  });

  test("going out: ink-2 at the fading weight", () => {
    const fading = ".TopicHeader-title.TopicHeader-fading";
    expect(value(fading, "color")).toBe("var(--ink-2)");
    expect(value(fading, "font-weight")).toBe("var(--headline-fading-weight)");
  });

  test("the number is red, wave-number's size on desktop", () => {
    expect(value(".TopicHeader-number", "color")).toBe("var(--red)");
    expect(value(".TopicHeader-number", "font-size")).toBe("var(--topic-number-phone)");
    expect(value(".TopicHeader-number", "font-size", WIDE)).toBe("var(--type-wave-number-size)");
  });

  test("a Chinese or Japanese kicker has a weight, not an italic", () => {
    for (const lang of ["zh", "ja"]) {
      const rule = rules.find((r) => r.selector.includes(`.TopicHeader-kicker:lang(${lang})`));
      expect(rule && cssValue(rule, "font-style")).toBe("normal");
      expect(rule && cssValue(rule, "font-weight")).toBe("var(--cjk-emphasis-weight)");
    }
  });
});

describe("the strip", () => {
  test("two columns on phones, four from the breakpoint", () => {
    expect(value(".TopicHeader-strip", "grid-template-columns")).toBe(
      normalize("repeat(2, minmax(0, 1fr))"),
    );
    expect(value(".TopicHeader-strip", "grid-template-columns", WIDE)).toBe(
      normalize("repeat(4, minmax(0, 1fr))"),
    );
  });

  test("each cell's two lines sit on the strip's rows, so a row's lines are equally tall", () => {
    expect(value(".TopicHeader-strip", "display")).toBe("grid");
    expect(value(".TopicHeader-cell", "display")).toBe("grid");
    expect(value(".TopicHeader-cell", "grid-row")).toBe("span 2");
    expect(value(".TopicHeader-cell", "grid-template-rows")).toBe("subgrid");
  });

  test("a row's notes line up at their first line", () => {
    expect(value(".TopicHeader-note", "align-items")).toBe("flex-start");
    expect(value(".TopicHeader-dots", "min-height")).toBe("var(--space-5)");
  });

  test("phones show the short note in place of the long one, wide screens the other way", () => {
    expect(value(".TopicHeader-long", "display")).toBe("none");
    expect(value(".TopicHeader-long", "display", WIDE)).toBe("inline");
    expect(value(".TopicHeader-short", "display")).toBeUndefined();
    expect(value(".TopicHeader-short", "display", WIDE)).toBe("none");
  });

  test("a ring is a dot without its fill", () => {
    expect(value(".TopicHeader-dot", "background")).toBe("var(--ink)");
    expect(value(".TopicHeader-ring", "background")).toBe("transparent");
  });
});

describe("Copy link", () => {
  test("hidden with scripting off, and only then", () => {
    expect(value(".CopyLink", "display")).toBe("inline-flex");
    expect(value(".CopyLink", "display", "(scripting: none)")).toBe("none");
  });

  test("its three texts share one cell, so its width does not change with them", () => {
    expect(value(".CopyLink-texts", "display")).toBe("inline-grid");
    expect(value(".CopyLink-text", "grid-area")).toBe(normalize("1 / 1"));
    expect(value(".CopyLink-other", "visibility")).toBe("hidden");
  });

  test("its status is clipped, not shown", () => {
    expect(value(".CopyLink-status", "clip-path")).toBe(normalize("inset(50%)"));
  });

  test("the header adds no motion of its own", () => {
    const own = rules.filter((r) => /\.(TopicHeader|CopyLink)/.test(r.selector));
    const moving = own.filter((r) =>
      r.declarations.some(([p]) => /^(animation|transition)/.test(p)),
    );
    expect(moving).toEqual([]);
  });
});

// #151: the later states of board 44.
describe("a topic later in its life", () => {
  test("a line under the breadcrumb: a bar in ink-2 on tint", () => {
    expect(value(".TopicHeader-aside", "border-inline-start")).toBe(
      normalize("var(--topic-note-bar) solid var(--ink-2)"),
    );
    expect(value(".TopicHeader-aside", "background")).toBe("var(--tint)");
  });

  test("a flat topic's number is ink-2 at weight 500, as its headline", () => {
    for (const selector of [
      ".TopicHeader-number.TopicHeader-fading",
      ".TopicHeader-title.TopicHeader-fading",
    ]) {
      expect(value(selector, "color")).toBe("var(--ink-2)");
      expect(value(selector, "font-weight")).toBe("var(--headline-fading-weight)");
    }
  });
});
