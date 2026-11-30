import { describe, expect, test } from "bun:test";
import { TWO_COLUMNS_FROM } from "../tokens/index.ts";
import { cssRules, cssValue, normalize, parseCss } from "./css.ts";
import { uiCss } from "./index.ts";

// #127: "What happened" and the correction notice, as the stylesheet sets them.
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

describe("what happened", () => {
  test("the summary is lead-body on desktop, board 04's size on phones", () => {
    expect(value(".WhatHappened-body", "font-size")).toBe("var(--summary-phone-size)");
    expect(value(".WhatHappened-body", "font-size", WIDE)).toBe("var(--type-lead-body-size)");
    expect(value(".WhatHappened-body", "max-width")).toBe("var(--summary-measure)");
  });

  test("the summary holds its drop cap, so nothing under a short one wraps around it", () => {
    expect(value(".WhatHappened-body", "display")).toBe("flow-root");
    expect(value(".WhatHappened-drop::first-letter", "float")).toBe("left");
  });

  test("the drop cap is not red: the design system keeps red for other things", () => {
    expect(value(".WhatHappened-drop::first-letter", "color")).toBeUndefined();
  });

  test("the two labels differ by their frame, not by colour alone", () => {
    expect(value(".WhatHappened-label", "border")).toContain("solid");
    expect(value('.WhatHappened-label[data-kind="unverified"]', "border-style")).toBe("dashed");
  });

  test("the notes' bar: red, and ink-2 when there is no summary yet (board 51)", () => {
    expect(value(".WhatHappened-aside", "border-inline-start")).toContain("var(--red)");
    expect(value('.WhatHappened-aside[data-kind="none"]', "border-inline-start-color")).toBe(
      "var(--ink-2)",
    );
  });

  test("a correction's title is red and bold (Notice README)", () => {
    const title = '.Notice[data-kind="correction"]>.Notice-title';
    const rule = rules.find((r) => r.selector.replace(/\s*>\s*/, ">") === title);
    expect(rule && cssValue(rule, "color")).toBe("var(--red)");
    expect(rule && cssValue(rule, "font-weight")).toBe("bold");
  });

  test("no motion of its own", () => {
    const own = rules.filter((r) => r.selector.includes(".WhatHappened"));
    expect(own.length).toBeGreaterThan(0);
    const moving = own.filter((r) =>
      r.declarations.some(([p]) => /^(animation|transition)/.test(p)),
    );
    expect(moving).toEqual([]);
  });
});
