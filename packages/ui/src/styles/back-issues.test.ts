import { describe, expect, test } from "bun:test";
import css from "../patterns/BackIssues/BackIssues.css" with { type: "text" };
import standCss from "../patterns/Newsstand/Newsstand.css" with { type: "text" };
import { BACK_ISSUES } from "../tokens/index.ts";
import { cssRules, normalize, parseCss } from "./css.ts";

// The Earlier pile's and the Back issues drawer's styles (issue 117) that
// their markup tests cannot see. That no box meets another, and the slide
// itself, are measured in a browser (the PR).

const DESKTOP = [normalize("(min-width: 960px)")];
const MOTION = normalize("(prefers-reduced-motion: no-preference)");
const declOf =
  (sheet: string) =>
  (selector: string, media: string[] = []) =>
    Object.fromEntries(
      cssRules(parseCss(sheet)).find(
        (r) => r.selector === selector && r.media.join() === media.join(),
      )?.declarations ?? [],
    );
const decl = declOf(css);
const stand = declOf(standCss);

describe("the drawer", () => {
  test("it grows from 0fr to 1fr, drawn until shut, and only when motion is allowed", () => {
    expect(decl(".BackIssues::details-content")).toEqual({
      display: "grid",
      "grid-template-rows": "0fr",
    });
    expect(decl(".BackIssues[open]::details-content")).toEqual({ "grid-template-rows": "1fr" });
    expect(decl(".BackIssues::details-content", [MOTION]).transition).toBe(
      "grid-template-rows var(--back-issues-move) ease,content-visibility var(--back-issues-move) allow-discrete",
    );
    expect(decl(".BackIssues-drawer")).toMatchObject({ "min-height": "0", overflow: "hidden" });
  });

  test("nothing moves under reduced motion: every transition is behind no-preference", () => {
    const moving = cssRules(parseCss(css)).filter((r) =>
      r.declarations.some(([p]) => /^(animation|transition)/.test(p)),
    );
    expect(moving.length).toBeGreaterThan(1);
    for (const r of moving) expect([r.selector, r.media]).toEqual([r.selector, [MOTION]]);
  });

  test("five places to a row on phones, as many as fit on desktop, twelve at most", () => {
    expect(BACK_ISSUES.phoneColumns).toBe("5");
    expect(BACK_ISSUES.columns).toBe("12");
    expect(decl(".BackIssues-list")["grid-template-columns"]).toBe(
      "repeat(var(--back-issues-phone-columns),minmax(0,1fr))",
    );
    expect(decl(".BackIssues-list", DESKTOP)["grid-template-columns"]).toStartWith(
      "repeat(auto-fill,minmax(max(var(--edition-paper-width),",
    );
  });

  test("the Close button is hidden with scripting off; the pile still shuts it", () => {
    expect(decl(".BackIssues-close", [normalize("(scripting: none)")])).toEqual({
      display: "none",
    });
  });

  test('"Earlier" stays one word on one line (Linux drew it wider than the sheet\'s inside)', () => {
    expect(decl(".BackIssues-earlier")["white-space"]).toBe("nowrap");
  });

  test("the pile is a control: at least the control height, its marker gone", () => {
    expect(decl(".BackIssues-pile")).toMatchObject({
      "min-height": "var(--control-min-height)",
      "list-style": "none",
    });
    expect(decl(".BackIssues-pile::-webkit-details-marker")).toEqual({ display: "none" });
  });
});

describe("in the newsstand", () => {
  test("the stand keeps the pile's room, and the pile rises into it by its own height", () => {
    expect(stand(".Newsstand-stand")["padding-inline"]).toBe(
      "calc(var(--space-1) + var(--back-issues-phone-width) + var(--space-2)) var(--space-1)",
    );
    expect(stand(".Newsstand-stand", DESKTOP)["padding-inline"]).toBe(
      "calc(var(--space-2) + var(--back-issues-width) + var(--space-3)) var(--space-2)",
    );
    expect(stand(".Newsstand-issues")["margin-top"]).toBe(
      "calc(-1 *(var(--back-issues-phone-height) + var(--newsstand-counter)))",
    );
    expect(stand(".Newsstand-issues", DESKTOP)["margin-top"]).toBe(
      "calc(-1 *(var(--back-issues-height) + var(--newsstand-counter)))",
    );
    // As big as that: the top sheet and the room right of and under it.
    expect(decl(".BackIssues-sheet:nth-child(3)")).toMatchObject({
      "margin-block-end":
        "calc(var(--back-issues-phone-height) - var(--back-issues-phone-sheet-height))",
      "margin-inline-end":
        "calc(var(--back-issues-phone-width) - var(--back-issues-phone-sheet-width))",
    });
  });

  test("the papers lie over the drawer's box, so they take their clicks", () => {
    expect(stand(".Newsstand-papers")).toMatchObject({ position: "relative", "z-index": "1" });
  });
});
