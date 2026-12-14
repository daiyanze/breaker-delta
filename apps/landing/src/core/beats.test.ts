import { describe, expect, test } from "bun:test";
import { BEATS, type Beat, liveBeats, parseBeats, withOrigins } from "./beats.ts";

const beat = (over: Partial<Beat> = {}): Beat => ({
  slug: "ai-tech",
  name: { en: "A", zh: "甲", "zh-Hant": "甲", ja: "エー" },
  line: { en: "a", zh: "甲", "zh-Hant": "甲", ja: "え" },
  origin: "https://ai-tech.example.org",
  bindings: { site: "AI_TECH_SITE", subscriptions: "AI_TECH_SUBSCRIPTIONS" },
  live: true,
  mail: true,
  ...over,
});
const other = (over: Partial<Beat> = {}) =>
  beat({
    slug: "science",
    origin: "https://science.example.org",
    bindings: { site: "SCIENCE_SITE", subscriptions: "SCIENCE_SUBSCRIPTIONS" },
    ...over,
  });

describe("the beat list (ADR 0026 section 3, issue 480)", () => {
  test("the official list is valid: one live beat, ai-tech, at its subdomain", () => {
    expect(BEATS.map((b) => [b.slug, b.origin, b.live])).toEqual([
      ["ai-tech", "https://ai-tech.breakerdelta.com", true],
    ]);
  });

  test("the official beats are on https, at the subdomain their slug names", () => {
    for (const b of BEATS) {
      const url = new URL(b.origin);
      expect({ slug: b.slug, protocol: url.protocol, label: url.hostname.split(".")[0] }).toEqual({
        slug: b.slug,
        protocol: "https:",
        label: b.slug,
      });
    }
  });

  test("only live beats are shown, in the list's order; no placeholder for one that is not live", () => {
    const list = parseBeats([beat(), other({ live: false })]);
    expect(liveBeats(list).map((b) => b.slug)).toEqual(["ai-tech"]);
  });

  test("an invalid list fails loudly, naming the problem", () => {
    expect(() => parseBeats([])).toThrow("invalid beat list");
    expect(() => parseBeats([beat({ live: false })])).toThrow("no live beat");
    expect(() =>
      parseBeats([beat({ name: { en: "A", zh: "", "zh-Hant": "", ja: "エー" } })]),
    ).toThrow("name.zh");
    expect(() => parseBeats([beat({ origin: "https://a.example.org/path" })])).toThrow("origin");
    expect(() => parseBeats([beat({ origin: "ftp://a.example.org" })])).toThrow("origin");
    expect(() => parseBeats([beat({ slug: "AI Tech" })])).toThrow("slug");
    expect(() => parseBeats([beat(), other({ slug: "ai-tech" })])).toThrow("duplicate slug");
    expect(() => parseBeats([beat(), other({ origin: "https://ai-tech.example.org" })])).toThrow(
      "duplicate origin",
    );
    expect(() =>
      parseBeats([beat(), other({ bindings: { site: "AI_TECH_SITE", subscriptions: "X" } })]),
    ).toThrow("binding");
    expect(() =>
      parseBeats([beat({ bindings: { site: "bad-name", subscriptions: "X" } })]),
    ).toThrow("bindings.site");
  });

  test("local mode replaces a beat's origin by slug, and the result is checked again", () => {
    const local = withOrigins(BEATS, { "ai-tech": "http://localhost:8788" });
    expect(local[0]?.origin).toBe("http://localhost:8788");
    expect(BEATS[0]?.origin).toBe("https://ai-tech.breakerdelta.com");
    expect(() => withOrigins(BEATS, { "ai-tech": "http://localhost:8788/" })).toThrow("origin");
  });
});
