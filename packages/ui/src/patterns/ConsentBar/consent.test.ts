import { describe, expect, test } from "bun:test";
import {
  ANSWER_DAYS,
  asksNotToTrack,
  CONSENT_KEY,
  gaScriptUrl,
  readAnswer,
  writeAnswer,
} from "./consent.ts";

const DAY = 24 * 60 * 60 * 1000;

function memory() {
  const items = new Map<string, string>();
  return {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
    items,
  };
}

describe("the cookie choice's rules (issue 155)", () => {
  test("an answer counts for 6 months, then the bar asks again", () => {
    const store = memory();
    const at = Date.UTC(2026, 11, 6);
    expect(readAnswer(() => store, at)).toBeNull();
    writeAnswer(() => store, "allow", at);
    expect(readAnswer(() => store, at + 170 * DAY)).toBe("allow");
    expect(readAnswer(() => store, at + (ANSWER_DAYS - 1) * DAY)).toBe("allow");
    expect(readAnswer(() => store, at + ANSWER_DAYS * DAY)).toBeNull();
    writeAnswer(() => store, "no", at);
    expect(readAnswer(() => store, at + DAY)).toBe("no");
  });

  test("a kept value that is not an answer, or a storage that refuses, means not asked", () => {
    const store = memory();
    store.items.set(CONSENT_KEY, "{not json");
    expect(readAnswer(() => store, 0)).toBeNull();
    store.items.set(CONSENT_KEY, JSON.stringify({ answer: "maybe", at: 0 }));
    expect(readAnswer(() => store, 0)).toBeNull();
    const refuses = () => {
      throw new Error("refused");
    };
    expect(readAnswer(refuses, 0)).toBeNull();
    expect(() => writeAnswer(refuses, "no", 0)).not.toThrow();
  });

  test("Do Not Track or Global Privacy Control means do not track", () => {
    expect(asksNotToTrack({ doNotTrack: "1" })).toBe(true);
    expect(asksNotToTrack({ globalPrivacyControl: true })).toBe(true);
    expect(asksNotToTrack({ doNotTrack: "0", globalPrivacyControl: false })).toBe(false);
    expect(asksNotToTrack({})).toBe(false);
  });

  test("Google Analytics' script is asked for by its measurement ID only", () => {
    expect(gaScriptUrl("G-ABC123")).toBe("https://www.googletagmanager.com/gtag/js?id=G-ABC123");
  });
});
