import { describe, expect, test } from "bun:test";
import {
  STRINGS as SITE,
  LANGUAGE_NAMES as SITE_LANGUAGE_NAMES,
  LOCAL_NAMES as SITE_LOCAL_NAMES,
} from "../../web/src/core/strings/index.ts";
import { LANGUAGE_NAMES, LOCAL_NAMES, STRINGS, translator } from "../src/core/strings/index.ts";

const LANGS = ["en", "zh", "ja"] as const;

describe("the landing page's strings (ADR 0026 section 6, issue 482)", () => {
  test("every key exists, non-empty, in all three languages", () => {
    const keys = Object.keys(STRINGS.en).sort();
    for (const lang of LANGS) {
      expect(Object.keys(STRINGS[lang]).sort()).toEqual(keys);
      for (const key of keys) {
        const text = STRINGS[lang][key as keyof (typeof STRINGS)["en"]];
        expect({ lang, key, empty: text.trim() === "" }).toEqual({ lang, key, empty: false });
      }
    }
  });

  test("a key the site has is the site's text, word for word, in every language", () => {
    const shared = Object.keys(STRINGS.en).filter((k) => !k.startsWith("landing."));
    expect(shared.length).toBeGreaterThan(20);
    for (const lang of LANGS) {
      for (const key of shared) {
        const site = (SITE[lang] as Readonly<Record<string, string>>)[key];
        const ours = (STRINGS[lang] as Readonly<Record<string, string>>)[key];
        expect({ lang, key, ours }).toEqual({ lang, key, ours: site });
      }
    }
  });

  test("a key of the landing page's own is not one the site has", () => {
    for (const key of Object.keys(STRINGS.en).filter((k) => k.startsWith("landing."))) {
      expect({ key, site: key in SITE.en }).toEqual({ key, site: false });
    }
  });

  test("each text keeps the placeholders its English has", () => {
    const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(STRINGS.en) as (keyof (typeof STRINGS)["en"])[]) {
      for (const lang of LANGS) {
        expect({ lang, key, names: names(STRINGS[lang][key]) }).toEqual({
          lang,
          key,
          names: names(STRINGS.en[key]),
        });
      }
    }
  });

  test("the language and local names are the site's", () => {
    expect(LANGUAGE_NAMES).toEqual(SITE_LANGUAGE_NAMES);
    expect(LOCAL_NAMES).toEqual(SITE_LOCAL_NAMES);
  });

  test("the translator fills placeholders", () => {
    expect(translator("en")("landing.cta.beat", { beat: "AI and tech" })).toBe(
      "Open the AI and tech beat",
    );
    expect(translator("ja")("landing.cta.beat", { beat: "AI・テック" })).toBe("AI・テック版を開く");
    expect(translator("zh")("landing.copyright", { year: 2027 })).toBe("© 2027 Breaker Delta");
  });
});
