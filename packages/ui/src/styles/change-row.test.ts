import { describe, expect, test } from "bun:test";
import rowCss from "../patterns/ChangeRow/ChangeRow.css" with { type: "text" };
import rowsCss from "../patterns/ChangeRows/ChangeRows.css" with { type: "text" };
import { TWO_COLUMNS_FROM } from "../tokens/index.ts";
import { cssRules, normalize, parseCss } from "./css.ts";

// The styles of a change row and the list of runs (#134) that their markup
// tests cannot see.

const DESKTOP = [normalize(`(min-width: ${TWO_COLUMNS_FROM})`)];

const decl = (css: string, selector: string, media: string[] = []) =>
  Object.fromEntries(
    cssRules(parseCss(css)).find((r) => r.selector === selector && r.media.join() === media.join())
      ?.declarations ?? [],
  );

const tag = (kind: string) => ({
  ...decl(rowCss, ".ChangeRow-tag"),
  ...decl(rowCss, `.ChangeRow[data-kind="${kind}"] .ChangeRow-tag`),
});

describe("a change row's tag (ChangeRow README)", () => {
  test("each kind is drawn as the README's table says", () => {
    const look = (kind: string) => {
      const t = tag(kind);
      const style = t["border-style"] ?? /\b(solid|double|dashed)\b/.exec(t.border ?? "")?.[1];
      return {
        back: t.background ?? "none",
        frame: style,
        line: t["border-color"] ?? "var(--ink)",
        text: t.color,
      };
    };
    // The kinds are `CHANGE_KINDS`; `ChangeRow.test.tsx` ties them to the contract.
    const kinds = [
      "wave_formed",
      "wave_rising",
      "summary_updated",
      "corrected",
      "withdrawn",
      "verdict",
      "went_flat",
    ];
    expect(Object.fromEntries(kinds.map((k) => [k, look(k)]))).toEqual({
      wave_formed: { back: "var(--red)", frame: "solid", line: "var(--red)", text: "var(--paper)" },
      wave_rising: { back: "none", frame: "solid", line: "var(--ink)", text: "var(--ink)" },
      summary_updated: {
        back: "none",
        frame: "solid",
        line: "var(--ink-2)",
        text: "var(--ink-2)",
      },
      corrected: { back: "none", frame: "solid", line: "var(--red)", text: "var(--red)" },
      withdrawn: { back: "none", frame: "double", line: "var(--red)", text: "var(--red)" },
      verdict: { back: "var(--ink)", frame: "solid", line: "var(--ink)", text: "var(--paper)" },
      went_flat: { back: "none", frame: "dashed", line: "var(--ink-2)", text: "var(--ink-2)" },
    });
  });

  test("the double frame is wide enough to show two lines, and grows inwards", () => {
    expect(tag("withdrawn")).toMatchObject({
      "border-width": "var(--change-row-tag-double)",
      padding: "var(--change-row-tag-double-padding)",
    });
  });
});

describe("a change row's layout", () => {
  test("on phones the tag has a line of its own; the title and the time share the next", () => {
    expect(decl(rowCss, ".ChangeRow")).toMatchObject({
      display: "flex",
      "flex-wrap": "wrap",
      "align-items": "baseline",
    });
    expect(decl(rowCss, ".ChangeRow-kind").flex).toBe("0 0 100%");
    expect(decl(rowCss, ".ChangeRow-body")).toMatchObject({
      display: "flex",
      flex: "1 1 100%",
      "align-items": "baseline",
    });
    expect(decl(rowCss, ".ChangeRow-body")["flex-wrap"]).toBeUndefined();
    expect(decl(rowCss, ".ChangeRow-main")).toMatchObject({ flex: "1 1 0", "min-width": "0" });
    expect(decl(rowCss, ".ChangeRow-time").flex).toBe("none");
  });

  test("on desktop the tag's column, then the title's with the time, wrapping as one", () => {
    expect(decl(rowCss, ".ChangeRow-kind", DESKTOP)).toEqual({
      "flex-basis": "var(--change-row-tag)",
    });
    expect(decl(rowCss, ".ChangeRow-body", DESKTOP)).toEqual({
      "flex-basis": "var(--change-row-main)",
    });
  });

  test("the title's link is as wide as its words, not its column", () => {
    expect(decl(rowCss, ".ChangeRow-title")["align-self"]).toBe("flex-start");
  });

  test("long text breaks inside its part", () => {
    expect(decl(rowCss, ".ChangeRow-main")["overflow-wrap"]).toBe("anywhere");
    expect(decl(rowCss, ".ChangeRow-tag")).toMatchObject({
      "max-width": "100%",
      "overflow-wrap": "anywhere",
    });
  });
});

describe("the list of runs", () => {
  test("a hair rule between two rows, none above the first or under the last", () => {
    expect(decl(rowsCss, ".ChangeRows-item + .ChangeRows-item")).toEqual({
      "border-top": "var(--rule-thin) solid var(--hair)",
    });
    expect(decl(rowsCss, ".ChangeRows-item")["border-top"]).toBeUndefined();
  });

  test("with no run, the sentence's rule runs the page's width, as a band's does", () => {
    const empty = decl(rowsCss, ".ChangeRows-empty");
    expect(empty["border-top"]).toBe("var(--rule-thin) solid var(--ink)");
    expect(empty["max-width"]).toBeUndefined();
  });
});
