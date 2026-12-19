import { describe, expect, test } from "bun:test";
import { cssRules, normalize, parseCss } from "./css.ts";
import { CSS_FILES } from "./index.ts";

// The masthead's rules (#110), read from its file as `uiCss()` holds it.
const file = CSS_FILES.find((f) => f.path === "patterns/Masthead/Masthead.css");
const rules = cssRules(parseCss(file?.text ?? ""));
const WIDE = "(min-width: 960px)";
const MOVING = "(prefers-reduced-motion: no-preference)";

/** The declarations of `selector`, outside any media query or inside `media`, normalized. */
function decls(selector: string, media?: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of rules) {
    if (r.selector !== selector || r.media.join(" and ") !== (media ?? "")) continue;
    for (const [p, v] of r.declarations) out[p] = normalize(v);
  }
  return out;
}

describe("the masthead's stylesheet", () => {
  test("is in the sheet", () => {
    expect(file?.layer).toBe("patterns");
  });

  test("the current item's line is the 4px rule, in red", () => {
    expect(decls(".Masthead-link[aria-current]")["box-shadow"]).toBe(
      normalize("inset 0 calc(-1 * var(--rule-heavy)) 0 var(--red)"),
    );
    expect(decls(".Masthead-item[aria-current]")["box-shadow"]).toBe(
      normalize("inset var(--rule-heavy) 0 0 var(--red)"),
    );
  });

  // The sheet-wide rule (every animation waits for motion) is `styles.test.ts`;
  // here, which parts move and where the boat rests when nothing does.
  test("the wave and the boat move only when motion is allowed; at rest the boat is in view", () => {
    const moving = rules
      .filter((r) => r.declarations.some(([p]) => p.startsWith("animation")))
      .map((r) => [r.selector, r.media.join()]);
    expect(moving.sort()).toEqual([
      [".Masthead-pitch", MOVING],
      [".Masthead-rise", MOVING],
      [".Masthead-swell", MOVING],
      [".Masthead-voyage", MOVING],
    ]);
    expect(decls(".Masthead-voyage").transform).toBe("translateX(25%)");
  });

  test("phones get the disclosure and the simplest mark; the breakpoint unfolds the navigation", () => {
    expect(decls(".Masthead-nav").display).toBe("none");
    expect(decls(".Masthead-nav", WIDE).display).toBe("flex");
    expect(decls(".Masthead-sections", WIDE).display).toBe("none");
    expect(decls(".Masthead-detail").display).toBe("none");
    expect(decls(".Masthead-detail", WIDE).display).toBe("inline");
  });

  test("a site name too long for a line wraps, so nothing scrolls sideways", () => {
    const wraps = (p: string) => rules.flatMap((r) => r.declarations.filter(([q]) => q === p));
    // Only the edition's line (cut with an ellipsis) and the search entry's
    // hidden label keep to one line; the name and the navigation wrap.
    expect(
      rules.filter((r) => r.declarations.some(([q]) => q === "white-space")).map((r) => r.selector),
    ).toEqual([".Masthead[data-bar][data-edition] .SearchEntry-label", ".Masthead-edition-text"]);
    expect(wraps("white-space").map(([, v]) => v)).toEqual(["nowrap", "nowrap"]);
    expect(decls(".Masthead-name")).toEqual({ "min-width": "0", "overflow-wrap": "anywhere" });
  });

  test("the one-row masthead: phones get the navigation as a row that scrolls sideways, the breakpoint puts it in the box", () => {
    const nav = ".Masthead[data-bar] .Masthead-nav";
    expect(decls(nav)).toMatchObject({
      display: "flex",
      order: "3",
      flex: "1 0 60%",
      "flex-wrap": "nowrap",
      "overflow-x": "auto",
    });
    expect(decls(nav, WIDE)).toMatchObject({ order: "0", "overflow-x": "visible" });
    // The action follows the navigation on its line, a touch target there.
    expect(decls(".Masthead[data-bar] .Masthead-action")).toEqual({
      order: "4",
      "min-height": "var(--control-min-height)",
    });
    expect(decls(".Masthead[data-bar] .Masthead-action", WIDE).order).toBe("0");
    expect(decls(".Masthead[data-bar] .Masthead-end").display).toBe("contents");
    expect(decls(".Masthead[data-bar] .Masthead-end", WIDE).display).toBe("flex");
    // A link keeps its width in the row, and a phone's is a touch target.
    expect(decls(".Masthead[data-bar] .Masthead-link")).toEqual({
      flex: "none",
      "min-height": "var(--control-min-height)",
    });
    // No rule under the row (owner, 2026-12-13: no rule between the site's sections).
    expect(decls(".Masthead[data-bar]")["border-bottom"]).toBeUndefined();
  });

  test("the wave band clips what moves in it, so nothing scrolls sideways", () => {
    expect(decls(".Masthead-wave").overflow).toBe("hidden");
  });
});
