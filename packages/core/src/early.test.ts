/** Early signals and lead time (#677). */
import { describe, expect, test } from "bun:test";
import { type EchoLike, firstHand, isEarlyCandidate, leadTimes, median } from "./index.ts";

const T0 = Date.UTC(2026, 11, 1, 9);
const HOUR = 3_600_000;
const echo = (id: string, groupId: string, heat = 0, at = T0, extra: Partial<EchoLike> = {}) => ({
  id,
  groupId,
  heat,
  firstSeenAt: at,
  ...extra,
});
const EARLY = ["official_blogs", "gh_releases", "openrouter"];
const HOT = new Map([
  ["hn", 300],
  ["lobsters", 0],
]);

describe("early candidates (issue 677)", () => {
  test("an official announcement alone is a candidate", () => {
    expect(isEarlyCandidate([echo("a", "official_blogs")], EARLY, HOT)).toBe(true);
  });

  test("a hot echo at or above its group's reference is a candidate; below is not", () => {
    expect(isEarlyCandidate([echo("a", "hn", 300)], EARLY, HOT)).toBe(true);
    expect(isEarlyCandidate([echo("a", "hn", 299)], EARLY, HOT)).toBe(false);
    // No positive reference: nothing there is hot.
    expect(isEarlyCandidate([echo("a", "lobsters", 9_999)], EARLY, HOT)).toBe(false);
  });

  test("needs a first-hand echo: signal, relay, stale or off-scope echoes alone are not", () => {
    const hotSignal = echo("m", "hn", 10_000, T0, { signalOnly: true });
    expect(isEarlyCandidate([hotSignal], EARLY, HOT)).toBe(false);
    expect(isEarlyCandidate([echo("r", "gh_releases", 0, T0, { relay: true })], EARLY, HOT)).toBe(
      false,
    );
    expect(
      isEarlyCandidate([echo("s", "official_blogs", 0, T0, { stale: true })], EARLY, HOT),
    ).toBe(false);
    expect(
      isEarlyCandidate([echo("o", "official_blogs", 0, T0, { outOfScope: true })], EARLY, HOT),
    ).toBe(false);
    // A hot signal echo with a first-hand echo beside it makes a candidate.
    expect(isEarlyCandidate([hotSignal, echo("d", "devto")], EARLY, HOT)).toBe(true);
    expect(firstHand([hotSignal, echo("d", "devto")]).map((e) => e.id)).toEqual(["d"]);
  });

  test("an ordinary echo is not a candidate", () => {
    expect(isEarlyCandidate([echo("d", "devto", 5)], EARLY, HOT)).toBe(false);
  });
});

describe("lead time (issue 677)", () => {
  const MEDIA = ["tech_media", "google_news"];

  test("L1 to forming and L2 to the first media echo, from the first echo", () => {
    const list = [
      echo("a", "official_blogs", 0, T0),
      echo("b", "hn", 0, T0 + 2 * HOUR),
      echo("c", "google_news", 0, T0 + 9 * HOUR),
      echo("d", "tech_media", 0, T0 + 5 * HOUR),
    ];
    expect(leadTimes(list, T0 + 3 * HOUR, MEDIA)).toEqual({ toWave: 3 * HOUR, toMedia: 5 * HOUR });
  });

  test("null while not formed or not in the media; 0 when the media had it first", () => {
    expect(leadTimes([echo("a", "hn")], null, MEDIA)).toEqual({ toWave: null, toMedia: null });
    expect(leadTimes([echo("a", "tech_media"), echo("b", "hn", 0, T0 + HOUR)], T0, MEDIA)).toEqual({
      toWave: 0,
      toMedia: 0,
    });
    expect(leadTimes([], T0, MEDIA)).toEqual({ toWave: null, toMedia: null });
  });

  test("median", () => {
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});
