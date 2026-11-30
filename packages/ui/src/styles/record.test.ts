import { describe, expect, test } from "bun:test";
import bandCss from "../patterns/Band/Band.css" with { type: "text" };
import heroCss from "../patterns/RecordHero/RecordHero.css" with { type: "text" };
import stepsCss from "../patterns/VerdictSteps/VerdictSteps.css" with { type: "text" };
import fieldCss from "../patterns/WaveField/WaveField.css" with { type: "text" };
import { TWO_COLUMNS_FROM } from "../tokens/index.ts";
import { cssRules, normalize, parseCss } from "./css.ts";

// The styles of the track record's overview (#130) that its markup tests
// cannot see, and of the band's `art` it uses.

const DESKTOP = [normalize(`(min-width: ${TWO_COLUMNS_FROM})`)];
const MOVING = ["(prefers-reduced-motion: no-preference)"];

const sheet = (css: string) => cssRules(parseCss(css));
const decl = (css: string, selector: string, media: string[] = []) =>
  Object.fromEntries(
    sheet(css).find((r) => r.selector === selector && r.media.join() === media.join())
      ?.declarations ?? [],
  );

describe("the track record's header", () => {
  test("the heading: 52px on phones, the PageHero README's clamp on desktop", () => {
    expect(decl(heroCss, ".RecordHero-title")["font-size"]).toBe("var(--page-hero-title-phone)");
    expect(decl(heroCss, ".RecordHero-title", DESKTOP)["font-size"]).toBe(
      normalize(
        "clamp(var(--page-hero-title-min), var(--page-hero-title-fluid), var(--page-hero-title-max))",
      ),
    );
  });

  test("the two parts wrap when both do not fit, and may shrink under their basis", () => {
    expect(decl(heroCss, ".RecordHero")["flex-wrap"]).toBe("wrap");
    expect(decl(heroCss, ".RecordHero-lead").flex).toBe("1 1 var(--record-lead-basis)");
    expect(decl(heroCss, ".RecordHero-side").flex).toBe("1 1 var(--record-side-basis)");
  });

  test("the score's size, by width", () => {
    expect(decl(heroCss, ".RecordHero-value")["font-size"]).toBe("var(--record-phone-score)");
    expect(decl(heroCss, ".RecordHero-value", DESKTOP)).toEqual({
      "font-size": "var(--record-score)",
    });
  });

  test("nothing of the overview is red but the drawing's stamp", () => {
    const red = [heroCss, fieldCss, stepsCss].flatMap((css) =>
      sheet(css)
        .filter((r) => r.declarations.some(([, v]) => v.includes("var(--red)")))
        .map((r) => r.selector),
    );
    expect(red).toEqual([".VerdictSteps-red"]);
  });
});

describe("every wave so far", () => {
  test("a heavy rule on top, none at its foot, and the parts wrap", () => {
    const strip = decl(fieldCss, ".WaveField");
    expect(strip["border-top"]).toBe("var(--rule-heavy) solid var(--ink)");
    expect(strip["border-bottom"]).toBeUndefined();
    expect(strip["flex-wrap"]).toBe("wrap");
    expect(decl(fieldCss, ".WaveField-text").flex).toBe("0 1 100%");
    expect(decl(fieldCss, ".WaveField-text", DESKTOP)).toEqual({
      "flex-basis": "var(--record-field-text)",
    });
    expect(decl(fieldCss, ".WaveField-marks").flex).toBe("1 1 var(--record-field-marks)");
  });
});

describe("how a verdict is made", () => {
  test("the stamp bobs only when motion is allowed", () => {
    const moving = sheet(stepsCss).filter((r) =>
      r.declarations.some(([p]) => p.startsWith("animation")),
    );
    expect(moving.map((r) => [r.selector, r.media])).toEqual([[".VerdictSteps-stamp", MOVING]]);
    expect(decl(stepsCss, ".VerdictSteps-stamp", MOVING)).toEqual({
      animation: "VerdictSteps-bob var(--record-bob) ease-in-out infinite",
    });
  });

  test("the drawing's width, by width of the page", () => {
    expect(decl(stepsCss, ".VerdictSteps-art").width).toBe("var(--record-phone-art)");
    expect(decl(stepsCss, ".VerdictSteps-art", DESKTOP).width).toBe("var(--record-art)");
  });

  test("a hair rule under each step but the last", () => {
    expect(decl(stepsCss, ".VerdictSteps-step")["border-bottom"]).toBe(
      "var(--rule-thin) solid var(--hair)",
    );
    expect(decl(stepsCss, ".VerdictSteps-step:last-child")).toEqual({ "border-bottom": "0" });
  });
});

describe("a band's drawing", () => {
  test("at the heading's right on phones, under it on desktop", () => {
    expect(decl(bandCss, ".Band-rail[data-art]")).toEqual({
      "flex-direction": "row",
      "align-items": "flex-end",
    });
    expect(decl(bandCss, ".Band-rail[data-art]", DESKTOP)).toEqual({
      "flex-direction": "column",
      "align-items": "flex-start",
    });
    expect(decl(bandCss, ".Band-heading")).toMatchObject({ flex: "1", "min-width": "0" });
    expect(decl(bandCss, ".Band-heading", DESKTOP)).toEqual({ flex: "none" });
  });
});
