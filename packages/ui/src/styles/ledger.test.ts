import { describe, expect, test } from "bun:test";
import ledgerCss from "../patterns/Ledger/Ledger.css" with { type: "text" };
import writersCss from "../patterns/WriterScores/WriterScores.css" with { type: "text" };
import { LEDGER, size, TWO_COLUMNS_FROM } from "../tokens/index.ts";
import { cssRules, normalize, parseCss } from "./css.ts";

// The styles of the track record's rows and writers (#131) that their
// markup tests cannot see.

const DESKTOP = [normalize(`(min-width: ${TWO_COLUMNS_FROM})`)];

const sheet = (css: string) => cssRules(parseCss(css));
const decl = (css: string, selector: string, media: string[] = []) =>
  Object.fromEntries(
    sheet(css).find((r) => r.selector === selector && r.media.join() === media.join())
      ?.declarations ?? [],
  );

describe("a ledger row", () => {
  // The row is a grid and its three parts are the grid's items (the part
  // around the test and the dates is `contents`): two lines, whatever the text.
  test("on phones two lines: the stamp with the dates, then the test", () => {
    expect(decl(ledgerCss, ".Ledger-row")).toMatchObject({
      display: "grid",
      "grid-template-columns": "minmax(0,max-content) minmax(min-content,1fr)",
    });
    expect(decl(ledgerCss, ".Ledger-main")).toEqual({ display: "contents" });
    const stamp = decl(ledgerCss, ".Ledger-stamp");
    expect([stamp["grid-row"], stamp["grid-column"]]).toEqual([undefined, undefined]);
    expect(decl(ledgerCss, ".Ledger-dates")).toMatchObject({
      "grid-row": "1",
      "grid-column": "2",
      "text-align": "end",
    });
    expect(decl(ledgerCss, ".Ledger-call")).toMatchObject({
      "grid-row": "2",
      "grid-column": "1 / -1",
    });
  });

  test("on desktop the stamp's column, then the test with the dates at its right where both fit", () => {
    expect(decl(ledgerCss, ".Ledger-row", DESKTOP)["grid-template-columns"]).toBe(
      "var(--ledger-stamp) minmax(0,1fr)",
    );
    expect(decl(ledgerCss, ".Ledger-main", DESKTOP)).toMatchObject({
      display: "flex",
      "flex-wrap": "wrap",
      "min-width": "0",
    });
    expect(decl(ledgerCss, ".Ledger-call").flex).toBe("1 1 var(--ledger-call)");
    expect(decl(ledgerCss, ".Ledger-dates").flex).toBe("0 0 var(--ledger-dates)");
    expect(decl(ledgerCss, ".Ledger-dates", DESKTOP)).toEqual({ "text-align": "start" });
    // From which page width the three columns fit beside the rail.
    const px = (v: string) => Number.parseFloat(v);
    const beside = (page: number) => {
      const content = Math.min(page - 2 * px(size("space-6")), px(size("content")));
      const row = content - px(size("rail")) - px(size("space-8"));
      const main = row - px(LEDGER.stamp) - px(size("space-6"));
      return main >= px(LEDGER.call) + px(size("space-6")) + px(LEDGER.dates);
    };
    expect([1440, 1180, 1179, 960].map(beside)).toEqual([true, true, false, false]);
  });

  test("the test is italic display type, by width, and upright at the CJK weight", () => {
    expect(decl(ledgerCss, ".Ledger-criterion")).toMatchObject({
      "font-family": "var(--font-display)",
      "font-size": "var(--ledger-phone-criterion)",
      "font-style": "italic",
    });
    expect(decl(ledgerCss, ".Ledger-criterion", DESKTOP)).toEqual({
      "font-size": "var(--ledger-criterion)",
    });
    const cjk = sheet(ledgerCss).find(
      (r) => r.selector.includes(".Ledger-criterion") && r.selector.includes(":lang(zh)"),
    );
    expect(Object.fromEntries(cjk?.declarations ?? [])).toEqual({
      "font-style": "normal",
      "font-weight": "var(--cjk-emphasis-weight)",
    });
  });

  test("long text breaks rather than widen the page", () => {
    for (const part of [".Ledger-call", ".Ledger-stamp", ".Ledger-dates"]) {
      expect(decl(ledgerCss, part)["min-width"]).toBe("0");
    }
    expect(decl(ledgerCss, ".Ledger-call")["overflow-wrap"]).toBe("anywhere");
    expect(decl(writersCss, ".WriterScores-text")["overflow-wrap"]).toBe("anywhere");
  });

  test("a hair rule under each row but the section's last", () => {
    expect(decl(ledgerCss, ".Ledger-row")["border-bottom"]).toBe(
      "var(--rule-thin) solid var(--hair)",
    );
    expect(decl(ledgerCss, ".Ledger-list:last-child > .Ledger-row:last-child")).toEqual({
      "border-bottom": "0",
      "padding-bottom": "0",
    });
  });

  test("the button names what it will do: one of its two texts shows", () => {
    expect(decl(ledgerCss, ".Ledger-more[open] .Ledger-showAll")).toEqual({ display: "none" });
    expect(decl(ledgerCss, ".Ledger-more:not([open]) .Ledger-showFewer")).toEqual({
      display: "none",
    });
  });
});

test("nothing of the rows or the writers moves or is red on its own: the stamp is", () => {
  for (const css of [ledgerCss, writersCss]) {
    const own = sheet(css).flatMap((r) => r.declarations);
    expect(own.filter(([p]) => /^(animation|transition)/.test(p))).toEqual([]);
    expect(own.filter(([, v]) => v.includes("--red"))).toEqual([]);
  }
});

test("a writer's bar is ink on hair, as high as the boards draw it", () => {
  expect(decl(writersCss, ".WriterScores-bar").height).toBe("var(--ledger-bar)");
  expect(decl(writersCss, ".WriterScores-track")).toEqual({ fill: "var(--hair)" });
  expect(decl(writersCss, ".WriterScores-rate")).toEqual({ fill: "var(--ink)" });
});
