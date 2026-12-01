/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { renderDocument } from "../../runtime/index.ts";
import { countdown, untilChange } from "./countdown.ts";
import NextEdition, { type NextEditionProps } from "./NextEdition.island.tsx";
import nextEditionStates from "./NextEdition.states.tsx";

// That it goes on counting in the browser: `ticking.test.tsx`.

const at = "2026-11-19T15:00:00+09:00";
const texts = {
  inMinutes: "in {minutes} min",
  inHours: "in {hours} h",
  inHoursMinutes: "in {hours} h {minutes} min",
  due: "due now",
};
const props: NextEditionProps = { ...texts, name: "Next edition:", at, time: "15:00" };
const AT = Date.parse(at);
const SECOND = 1000;
const MINUTE = 60 * SECOND;

describe("the countdown", () => {
  test("counts down to the next run, whatever the interval", () => {
    const before = (ms: number) => countdown(AT, AT - ms, texts);
    expect([31, 30, 1].map((m) => before(m * MINUTE))).toEqual([
      "in 31 min",
      "in 30 min",
      "in 1 min",
    ]);
    // Three hours, a day: intervals the setting allows.
    expect(before(180 * MINUTE)).toBe("in 3 h");
    expect(before(179 * MINUTE)).toBe("in 2 h 59 min");
    expect(before(60 * MINUTE)).toBe("in 1 h");
    expect(before(1439 * MINUTE)).toBe("in 23 h 59 min");
  });

  test("a started minute counts, and the time come is due, not a negative number", () => {
    expect(countdown(AT, AT - 30 * SECOND, texts)).toBe("in 1 min");
    expect(countdown(AT, AT - 1, texts)).toBe("in 1 min");
    expect(countdown(AT, AT, texts)).toBe("due now");
    expect(countdown(AT, AT + 5 * MINUTE, texts)).toBe("due now");
  });

  test("the words change when the wait it gives is over, and not before; then never again", () => {
    for (const ms of [31 * MINUTE, 31 * MINUTE - 10 * SECOND, MINUTE, 1]) {
      const now = AT - ms;
      const wait = untilChange(AT, now) as number;
      expect(wait).toBeGreaterThan(0);
      expect(wait).toBeLessThanOrEqual(MINUTE);
      expect(countdown(AT, now + wait - 1, texts)).toBe(countdown(AT, now, texts));
      expect(countdown(AT, now + wait, texts)).not.toBe(countdown(AT, now, texts));
    }
    expect(untilChange(AT, AT)).toBeNull();
  });
});

describe("the next edition", () => {
  test("the server writes the time and no countdown: it has no clock of the reader's", () => {
    const out = renderDocument(<NextEdition {...props} />);
    expect(out).toStartWith('<!doctype html><bd-island name="NextEdition" props="');
    expect(out).toContain(
      '<p class="NextEdition-label"><span class="NextEdition-name">Next edition: </span><time class="NextEdition-time" datetime="2026-11-19T15:00:00+09:00">15:00</time></p>',
    );
  });

  test("it is not a link or a button: it is not out yet", () => {
    for (const p of Object.values(nextEditionStates.states)) {
      expect(renderDocument(<NextEdition {...p} />)).not.toMatch(/<(a|button)\b/);
    }
  });

  test("the catalog's fixed clock counts on the server too", () => {
    const now = "2026-11-19T14:29:00+09:00";
    expect(renderDocument(<NextEdition {...props} now={now} />)).toContain(
      '<span class="NextEdition-in"> in 31 min</span>',
    );
  });
});
