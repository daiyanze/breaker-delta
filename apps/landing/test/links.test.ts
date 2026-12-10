import { describe, expect, test } from "bun:test";
import { pathIn as sitePathIn } from "../../web/src/core/languages.ts";
import { TRACK_RECORD_PATH } from "../../web/src/core/pages/verdicts.tsx";
import { pathIn } from "../src/core/languages.ts";
import { RECORD_PATH } from "../src/core/links.ts";

const SITE = { defaultLanguage: "en", languages: ["en", "zh", "ja"] } as const;

describe("the landing page's links into a beat match the beat's paths (issue 486)", () => {
  test("the track record is where the site serves it", () => {
    expect(RECORD_PATH).toBe(TRACK_RECORD_PATH);
  });

  test("a path in each language is the site's, for a beat whose default language is English", () => {
    for (const lang of SITE.languages) {
      for (const path of ["/", RECORD_PATH]) {
        expect(pathIn(path, lang)).toBe(sitePathIn(path, lang, SITE as never));
      }
    }
  });
});
