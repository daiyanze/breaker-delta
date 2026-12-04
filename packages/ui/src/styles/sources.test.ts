import { describe, expect, test } from "bun:test";
import scanCss from "../patterns/ScanHistory/ScanHistory.css" with { type: "text" };
import echoesCss from "../patterns/SourceEchoes/SourceEchoes.css" with { type: "text" };
import headerCss from "../patterns/SourceHeader/SourceHeader.css" with { type: "text" };
import membersCss from "../patterns/SourceMembers/SourceMembers.css" with { type: "text" };
import rowCss from "../patterns/SourceRow/SourceRow.css" with { type: "text" };
import { TWO_COLUMNS_FROM } from "../tokens/index.ts";
import { cssRules, normalize, parseCss } from "./css.ts";

// The styles of the sources page and a group's page (issue 136) that their
// markup tests cannot see.

const DESKTOP = [normalize(`(min-width: ${TWO_COLUMNS_FROM})`)];

const decl = (css: string, selector: string, media: string[] = []) =>
  Object.fromEntries(
    cssRules(parseCss(css))
      .filter((r) => r.selector === selector && r.media.join() === media.join())
      .flatMap((r) => r.declarations),
  );

describe("a source row", () => {
  test("on phones the name takes the whole line, so the bar goes under it (README)", () => {
    expect(decl(rowCss, ".SourceRow")["flex-wrap"]).toBe("wrap");
    expect(decl(rowCss, ".SourceRow-source").flex).toBe("1 1 100%");
    expect(decl(rowCss, ".SourceRow-source", DESKTOP).flex).toBe("1 1 var(--sources-name-column)");
    // On phones the bar's column does not grow, so a wrapped status leaves every bar one length.
    expect(decl(rowCss, ".SourceRow-count").flex).toBe("0 1 var(--sources-count-column)");
    expect(decl(rowCss, ".SourceRow-count", DESKTOP).flex).toBe("1 1 var(--sources-count-column)");
    expect(decl(rowCss, ".SourceRow-status", DESKTOP).flex).toBe(
      "0 0 var(--sources-status-column)",
    );
  });

  test("the bar is hair with a blue value, 12px high, beside its number", () => {
    expect(decl(rowCss, ".SourceRow-count").display).toBe("flex");
    expect(decl(rowCss, ".SourceRow-bar").height).toBe("var(--sources-bar)");
    expect(decl(rowCss, ".SourceRow-track").fill).toBe("var(--hair)");
    expect(decl(rowCss, ".SourceRow-value").fill).toBe("var(--blue)");
    expect(decl(rowCss, ".SourceRow-number").flex).toBe("none");
  });

  test("a problem is red and bold; the name is a control's height", () => {
    expect(decl(rowCss, ".SourceRow-status[data-problem]")).toEqual({
      color: "var(--red)",
      "font-weight": "bold",
    });
    expect(decl(rowCss, ".SourceRow-link")["min-height"]).toBe("var(--control-min-height)");
  });
});

describe("a group's page", () => {
  test("the title and sentence take the list pages' header values", () => {
    expect(decl(headerCss, ".SourceHeader-title")["font-size"]).toBe(
      "var(--page-hero-title-phone)",
    );
    expect(decl(headerCss, ".SourceHeader-title", DESKTOP)["font-size"]).toBe(
      normalize(
        "clamp(var(--page-hero-title-min), var(--page-hero-title-fluid), var(--page-hero-title-max))",
      ),
    );
    expect(decl(headerCss, ".SourceHeader-text").color).toBe("var(--ink-2)");
  });

  test("the figures sit between a heavy rule and a thin one; a problem is red", () => {
    const figures = decl(headerCss, ".SourceHeader-figures");
    expect(figures["border-top"]).toBe("var(--rule-heavy) solid var(--ink)");
    expect(figures["border-bottom"]).toBe("var(--rule-thin) solid var(--ink)");
    expect(decl(headerCss, ".SourceHeader-figures", DESKTOP)["grid-template-columns"]).toBe(
      normalize("repeat(auto-fit, minmax(var(--sources-figure-column), 1fr))"),
    );
    expect(decl(headerCss, ".SourceHeader-value[data-problem]")).toEqual({ color: "var(--red)" });
  });

  test("a figure breaks between words, so Japanese leaves no ー alone on a line", () => {
    const value = decl(headerCss, ".SourceHeader-value");
    expect(value["word-break"]).toBe("keep-all");
    expect(value["overflow-wrap"]).toBe("anywhere");
  });

  test("scans: reported ink, late sun in an ink frame, missed a red frame with a cross", () => {
    expect(decl(scanCss, ".ScanHistory-reported")).toEqual({ fill: "var(--ink)" });
    expect(decl(scanCss, ".ScanHistory-late")).toEqual({
      fill: "var(--sun)",
      stroke: "var(--ink)",
    });
    expect(decl(scanCss, ".ScanHistory-missed")).toEqual({ fill: "none", stroke: "var(--red)" });
    expect(decl(scanCss, ".ScanHistory-strip")["max-width"]).toBe("var(--sources-scans)");
  });

  test("an echo's headline is the clipping headline on desktop, the note under it on phones", () => {
    expect(decl(echoesCss, ".SourceEchoes-title", DESKTOP)["font-size"]).toBe(
      "var(--type-clip-headline-size)",
    );
    expect(decl(echoesCss, ".SourceEchoes-title")["font-size"]).toBe("var(--sources-echo-phone)");
    expect(decl(echoesCss, ".SourceEchoes-note").flex).toBe("1 1 100%");
    expect(decl(echoesCss, ".SourceEchoes-note", DESKTOP).flex).toBe(
      "0 1 var(--sources-echo-note)",
    );
    expect(decl(echoesCss, ".SourceEchoes-row")["min-height"]).toBe("var(--control-min-height)");
  });
});

describe("who is inside", () => {
  test("columns at least 260px wide, so two on desktop and one on a phone (boards 22 and 23)", () => {
    const list = decl(membersCss, ".SourceMembers");
    expect(list.columns).toBe("2 var(--sources-members-column)");
    expect(list["column-gap"]).toBe("var(--space-7)");
    expect(list["font-size"]).toBe("var(--sources-name)");
    const item = decl(membersCss, ".SourceMembers-item");
    expect(item["padding-block"]).toBe("var(--sources-member-pad)");
    expect(item["border-bottom"]).toBe("var(--rule-thin) solid var(--hair)");
    expect(item["break-inside"]).toBe("avoid");
  });
});
