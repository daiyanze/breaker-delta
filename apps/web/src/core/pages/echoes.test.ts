import { describe, expect, test } from "bun:test";
import { translator } from "../strings/index.ts";
import { categoriesOf, filterHref, heroText, sourceFilter, waveLine } from "./echoes.tsx";

const t = translator("en");
const site = { languages: ["en", "zh", "ja"] as const, defaultLanguage: "en" as const };
const meta = { ...site, languages: [...site.languages] };

describe("the source filter", () => {
  test("a category is a filter; anything else, or nothing, is every source", () => {
    expect(sourceFilter("forum")).toBe("forum");
    expect(sourceFilter("key_accounts")).toBe("key_accounts");
    expect(sourceFilter(null)).toBeNull();
    expect(sourceFilter("")).toBeNull();
    expect(sourceFilter("Forum")).toBeNull();
    expect(sourceFilter("newsletters")).toBeNull();
  });

  test("the categories of the echoes' groups, once each, in the contract's order", () => {
    const of: Record<string, "forum" | "press" | "lab_blog"> = {
      hn: "forum",
      lobsters: "forum",
      media: "press",
      blogs: "lab_blog",
    };
    const echoes = ["media", "hn", "blogs", "lobsters", "unknown"].map((groupId) => ({ groupId }));
    expect(categoriesOf(echoes, (g) => of[g], null)).toEqual(["lab_blog", "forum", "press"]);
    expect(categoriesOf([], (g) => of[g], null)).toEqual([]);
    expect(categoriesOf(echoes, (g) => of[g], "papers")).toEqual([
      "lab_blog",
      "forum",
      "papers",
      "press",
    ]);
  });

  test("each filter's URL is the page in its language, the rest of the query kept", () => {
    expect(filterHref({ search: "" }, "forum", "en", meta)).toBe("/echoes?source=forum");
    expect(filterHref({ search: "?source=forum" }, null, "en", meta)).toBe("/echoes");
    expect(filterHref({ search: "?set=busy&source=press" }, "forum", "zh", meta)).toBe(
      "/zh/echoes?set=busy&source=forum",
    );
    expect(filterHref({ search: "?set=busy&source=press" }, null, "ja", meta)).toBe(
      "/ja/echoes?set=busy",
    );
  });
});

describe("the page's text", () => {
  test("the header counts the day's echoes: many, one, none", () => {
    expect(heroText(214, t)).toContain("All 214 from today are here");
    expect(heroText(1, t)).toContain("Today’s one echo is here");
    expect(heroText(0, t)).toContain("None has come in today yet");
  });

  test("a row's wave: its short title in the page's language, else no name", () => {
    const wave = {
      shortTitles: [
        { lang: "en", text: "Founder CEO ousted" },
        { lang: "zh", text: "创始人 CEO 出局" },
      ],
    };
    expect(waveLine(wave, "en", t)).toBe("part of Founder CEO ousted");
    expect(waveLine(wave, "zh", translator("zh"))).toBe("属于「创始人 CEO 出局」");
    expect(waveLine(wave, "ja", translator("ja"))).toBe("ある波の一部");
    expect(waveLine({ shortTitles: [] }, "en", t)).toBe("part of a wave");
  });

  test("no line says how many sources make a wave", () => {
    // `waveThreshold` is a setting (3 by default).
    for (const lang of ["en", "zh", "ja"] as const) {
      const tr = translator(lang);
      for (const key of [
        "echoes.single.note",
        "echoes.seeks",
        "echoes.seeks.sun",
        "echoes.wave.note",
      ] as const) {
        expect(tr(key, { count: 3 })).not.toMatch(/\b(two|second)\b|两|二つ目|第二/);
      }
    }
  });
});
