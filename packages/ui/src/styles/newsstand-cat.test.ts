import { describe, expect, test } from "bun:test";
import css from "../patterns/NewsstandCat/NewsstandCat.css" with { type: "text" };
import { cssRules, normalize, parseCss } from "./css.ts";

// The newsstand cat's styles (issue 118) that its markup tests cannot see.
// What a browser shows with them: the PR.

const sheet = cssRules(parseCss(css));
const MOTION = normalize("(prefers-reduced-motion: no-preference)");
const rule = (selector: string, media: string[] = []) =>
  Object.fromEntries(
    sheet.find((r) => r.selector === selector && r.media.join() === media.join())?.declarations ??
      [],
  );

describe("the newsstand cat's stylesheet", () => {
  test("nothing moves and no pose but the sleeping one shows unless motion is allowed", () => {
    const moving = sheet.filter((r) =>
      r.declarations.some(([p]) => /^(animation|transition)/.test(p)),
    );
    expect(moving.length).toBeGreaterThan(0);
    for (const r of moving) expect(r.media).toEqual([MOTION]);
    // Every rule that reads the state is inside the same query.
    const states = sheet.filter((r) => r.selector.includes("data-state"));
    expect(states.length).toBeGreaterThan(0);
    for (const r of states) expect(r.media).toEqual([MOTION]);
    expect(rule(".NewsstandCat-awake, .NewsstandCat-standing").display).toBe("none");
    expect(rule(".NewsstandCat-asleep").display).toBeUndefined();
  });

  test("what lies below the roof line is cut off, with the roof's height above it for the jump", () => {
    expect(rule(".NewsstandCat")).toMatchObject({
      "inline-size": "var(--newsstand-cat-width)",
      "block-size": "var(--newsstand-roof)",
      "clip-path": "inset(calc(-1 * var(--newsstand-roof)) 0 0 0)",
    });
    expect(rule(".NewsstandCat-pose").bottom).toBe("calc(-1 * var(--newsstand-cat-sink-lying))");
    expect(rule(".NewsstandCat-standing").bottom).toBe(
      "calc(-1 * var(--newsstand-cat-sink-standing))",
    );
  });

  test("away it jumps down out of sight and stays; away and coming back it takes no clicks", () => {
    expect(rule('.NewsstandCat[data-state="away"] .NewsstandCat-body', [MOTION]).animation).toBe(
      "NewsstandCat-away var(--newsstand-cat-away) ease-in forwards",
    );
    expect(
      rule('.NewsstandCat:is([data-state="away"], [data-state="back"])', [MOTION])[
        "pointer-events"
      ],
    ).toBe("none");
  });
});
