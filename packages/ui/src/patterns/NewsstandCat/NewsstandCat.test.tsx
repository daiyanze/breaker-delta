/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { renderDocument } from "../../runtime/index.ts";
import { NEWSSTAND_CAT } from "../../tokens/index.ts";
import { DELTA } from "../Mascot/delta.tsx";
import css from "./NewsstandCat.css" with { type: "text" };
import NewsstandCat, {
  CAT_TIMES,
  type CatEvent,
  type CatState,
  nextState,
} from "./NewsstandCat.island.tsx";

// The cat on the newsstand's roof (#118): what it does on a click, what the
// server draws, and where the drawing lies. That its timers run and stop:
// `behaviour.test.tsx`; that its stylesheet moves nothing unless motion is
// allowed: `styles/newsstand-cat.test.ts`. What a browser shows (no pixel
// while hiding, nothing moving with motion reduced): the PR.

const html = renderDocument(<NewsstandCat />);
const body = html.slice(html.indexOf("<bd-island"));

describe("what a click does", () => {
  const all: CatState[] = ["asleep", "awake", "away", "back"];
  const after = (event: CatEvent) => all.map((s) => nextState(s, event));

  test("one click wakes it, a double click sends it away; away or coming back it takes no clicks", () => {
    expect(after("click")).toEqual(["awake", "awake", "away", "back"]);
    expect(after("dblclick")).toEqual(["away", "away", "away", "back"]);
  });

  test("its timer: awake falls asleep, away comes back, back lies down asleep", () => {
    expect(after("timer").slice(1)).toEqual(["asleep", "back", "asleep"]);
    expect(CAT_TIMES.asleep).toBeNull();
  });

  test("the browser's click, click, dblclick ends away: the wake on the way does not stop it", () => {
    const end = (["click", "click", "dblclick"] as const).reduce(nextState, "asleep" as CatState);
    expect(end).toBe("away");
  });

  test("back 5 seconds after the double click (the issue), timings from the tokens", () => {
    expect(CAT_TIMES.away).toBe(5000);
    expect(CAT_TIMES.awake).toBe(Number.parseFloat(NEWSSTAND_CAT.awake) * 1000);
    expect(CAT_TIMES.back).toBe(Number.parseFloat(NEWSSTAND_CAT.back) * 1000);
  });
});

describe("what the server draws", () => {
  test("decoration: hidden from assistive technology, nothing to focus or press", () => {
    expect(body).toStartWith(
      '<bd-island name="NewsstandCat" props="{}"><span class="NewsstandCat" data-state="asleep" aria-hidden="true">',
    );
    expect(body).not.toMatch(/<(a|button|input|select|textarea|details|summary)\b/);
    expect(body).not.toMatch(/tabindex|role=|aria-label|contenteditable/);
    expect(body).not.toMatch(/<svg(?![^>]*aria-hidden="true")/);
  });

  test("the Mascot's own poses, lying asleep and awake, and standing", () => {
    for (const pose of ["napping", "half-awake", "standing"]) {
      expect(body).toContain(`data-mascot="delta" data-pose="${pose}"`);
    }
  });

  const pose = (name: string) => {
    const at = body.indexOf(`<span class="NewsstandCat-pose NewsstandCat-${name}">`);
    return body.slice(at, body.indexOf("</span>", at));
  };
  /** Shapes that are the standing pose's legs, and the lying poses' haunch line. */
  const legs = ["M76,46 V66", "M86,46 V66", "M106,46 V66", "M116,46 V66"];
  const haunch = "M101,66 C101,57 109,52 118,55";

  test("lying, no legs; standing, no haunch line", () => {
    for (const name of ["asleep", "awake"]) {
      for (const leg of legs) expect(pose(name)).not.toContain(leg);
      expect(pose(name)).toContain(haunch);
    }
    for (const leg of legs) expect(pose("standing")).toContain(leg);
    expect(pose("standing")).not.toContain(haunch);
  });

  test("the tail is the first shape of each lying pose, the one the stylesheet moves", () => {
    for (const name of ["asleep", "awake"]) {
      expect(pose(name)).toMatch(
        /^<span[^>]*><svg[^>]*><path class="Mascot-stroke-cat" stroke-width="6" stroke-linecap="round" d="M118,60 C134,64 147,58 145,46 C144,39 136,39 137,45"/,
      );
    }
  });
});

describe("the drawing on the roof", () => {
  test("each pose sinks its view box below the roof line to the boards' line", () => {
    const bottom = (viewBox: string) => {
      const [, y = 0, , h = 0] = viewBox.split(" ").map(Number);
      return y + h;
    };
    expect(`${bottom(DELTA.napping.viewBox) - NEWSSTAND_CAT.line}px`).toBe(NEWSSTAND_CAT.sinkLying);
    expect(`${bottom(DELTA["half-awake"].viewBox) - NEWSSTAND_CAT.line}px`).toBe(
      NEWSSTAND_CAT.sinkLying,
    );
    expect(`${bottom(DELTA.standing.viewBox) - NEWSSTAND_CAT.line}px`).toBe(
      NEWSSTAND_CAT.sinkStanding,
    );
  });

  test("away, the whole standing cat ends below the roof line, and is not drawn", () => {
    const [, top = 0] = DELTA.standing.viewBox.split(" ").map(Number);
    // The standing cat's height above the roof line, in pixels (its view box is drawn 1:1).
    expect(Number.parseFloat(NEWSSTAND_CAT.hopDown)).toBeGreaterThan(NEWSSTAND_CAT.line - top);
    const away = /@keyframes NewsstandCat-away \{([\s\S]*?)\n {2}\}/.exec(css)?.[1] ?? "";
    expect(away).toMatch(
      /100% \{\s*transform: translateY\(var\(--newsstand-cat-hop-down\)\);\s*visibility: hidden;\s*\}\s*$/,
    );
  });
});
