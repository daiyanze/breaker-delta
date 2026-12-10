import { describe, expect, test } from "bun:test";
import { LanguageSchema, OutcomeSchema, SettingsSchema } from "@bd/contracts";
import {
  comparableTitle,
  decideVerdict,
  enoughEvidence,
  type ReviewOutcome,
  tooLittleEvidenceReason,
  withoutOwnEchoes,
} from "./index.ts";

const MIN = SettingsSchema.parse({}).reviewMinEvidence;
const OUTCOMES = OutcomeSchema.options as readonly ReviewOutcome[];

describe("withoutOwnEchoes", () => {
  test("drops an item whose URL is one of the system's echoes, normalised either side", () => {
    const echoes = [{ url: "https://alpha.example.com/acme-rocket", title: "Acme" }];
    const kept = withoutOwnEchoes(
      [
        { id: "a", url: "http://Alpha.example.com/acme-rocket/?utm_source=x#top" },
        { id: "b", url: "https://news.test/acme" },
      ],
      echoes,
    );
    expect(kept.map((k) => k.id)).toEqual(["b"]);
  });

  test("drops an item with no http(s) URL, and repeats of one URL", () => {
    const kept = withoutOwnEchoes(
      [
        { id: "a", url: "javascript:alert(1)" },
        { id: "b", url: "not a url" },
        { id: "c", url: "https://news.test/a" },
        { id: "d", url: "https://news.test/a/" },
      ],
      [],
    );
    expect(kept).toEqual([{ id: "c", url: "https://news.test/a" }]);
  });

  test("property: no kept item is an echo by URL or title, and every outside item is kept", () => {
    const echoes = Array.from({ length: 8 }, (_, i) => ({
      url: `https://g${i % 3}.example.com/s/${i}`,
      title: `Echo headline ${i}`,
    }));
    const outside = Array.from({ length: 8 }, (_, i) => ({
      url: `https://news${i}.test/a/${i}`,
      titles: [`Outside report ${i}`],
    }));
    for (let mask = 0; mask < 1 << 8; mask++) {
      // Half the echoes come back under their own URL, half under an
      // aggregator's link with their title (and the outlet's suffix).
      const mixed = [
        ...echoes
          .filter((_, i) => mask & (1 << i))
          .map((e, i) =>
            i % 2 === 0
              ? { url: e.url, titles: ["unrelated"] }
              : {
                  url: `https://news.google.com/rss/articles/x${i}`,
                  titles: [`${e.title} - Outlet`, ` ECHO  headline ${e.title.slice(-1)}`],
                },
          ),
        ...outside,
      ];
      const kept = withoutOwnEchoes(mixed, echoes);
      for (const k of kept) expect(echoes.map((e) => e.url)).not.toContain(k.url);
      expect(kept).toEqual(outside);
    }
  });

  test("an article held as an echo, found through Google News, is left out by its title", () => {
    const echoes = [
      {
        url: "https://techcrunch.com/2026/11/20/acme-launches-rocket",
        title: "Acme launches rocket",
      },
    ];
    const kept = withoutOwnEchoes(
      [
        {
          url: "https://news.google.com/rss/articles/CBMiTechCrunchAcme?oc=5",
          titles: ["Acme launches rocket - TechCrunch", "Acme launches rocket"],
        },
        {
          url: "https://news.google.com/rss/articles/Other?oc=5",
          titles: ["Acme rocket reaches customers - The Verge", "Acme rocket reaches customers"],
        },
      ],
      echoes,
    );
    expect(kept.map((k) => k.url)).toEqual(["https://news.google.com/rss/articles/Other?oc=5"]);
  });

  test("comparableTitle folds width, case and spaces", () => {
    expect(comparableTitle("  ＡＣＭＥ   Ships\n")).toBe("acme ships");
  });
});

describe("decideVerdict", () => {
  test("with nothing offered the verdict is undetermined, whatever the model said", () => {
    for (const result of OUTCOMES) {
      expect(decideVerdict([], { result, evidenceIds: ["e1"] }, 1)).toEqual({
        outcome: "undetermined",
        evidenceIds: [],
        tooLittle: true,
      });
    }
  });

  test("a model not asked (null) gives undetermined", () => {
    expect(decideVerdict(["x"], null, 1).outcome).toBe("undetermined");
  });

  test("ids the model was not offered, an echo id among them, are dropped", () => {
    const d = decideVerdict(
      ["ev1", "ev2"],
      { result: "hit", evidenceIds: ["echo9", "ev2", "ev2"] },
      1,
    );
    expect(d).toEqual({ outcome: "hit", evidenceIds: ["ev2"], tooLittle: false });
  });

  test("fewer cited than the minimum is undetermined, and keeps what it cited", () => {
    const d = decideVerdict(["a", "b", "c"], { result: "miss", evidenceIds: ["a"] }, 2);
    expect(d).toEqual({ outcome: "undetermined", evidenceIds: ["a"], tooLittle: true });
  });

  test("property: the outcome stands only with at least min offered and min cited", () => {
    const ids = ["a", "b", "c", "d"];
    for (let min = 1; min <= 5; min++) {
      for (let offeredMask = 0; offeredMask < 16; offeredMask++) {
        const offered = ids.filter((_, i) => offeredMask & (1 << i));
        for (let citedMask = 0; citedMask < 64; citedMask++) {
          const cited = [...ids, "echo1", "echo2"].filter((_, i) => citedMask & (1 << i));
          for (const result of OUTCOMES) {
            const d = decideVerdict(offered, { result, evidenceIds: cited }, min);
            const valid = cited.filter((id) => offered.includes(id));
            expect(d.evidenceIds).toEqual(valid);
            const stands = offered.length >= min && valid.length >= min;
            expect(d.outcome).toBe(stands ? result : "undetermined");
            expect(d.tooLittle).toBe(!stands);
          }
        }
      }
    }
  });

  test("the default minimum is at least one", () => {
    expect(MIN).toBeGreaterThanOrEqual(1);
    expect(enoughEvidence(0, MIN)).toBe(false);
    expect(enoughEvidence(MIN, MIN)).toBe(true);
    expect(enoughEvidence(0, 0)).toBe(false);
  });
});

describe("tooLittleEvidenceReason", () => {
  test("has a sentence in every language, with the numbers in it", () => {
    for (const lang of LanguageSchema.options) {
      const text = tooLittleEvidenceReason(lang, 0, 2);
      expect(text).toContain("0");
      expect(text).toContain("2");
      expect(text.length).toBeLessThanOrEqual(600);
    }
  });
});
