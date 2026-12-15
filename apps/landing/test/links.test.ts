import { describe, expect, test } from "bun:test";
import { pathIn as sitePathIn } from "../../web/src/core/languages.ts";
import { WAVES_PATH } from "../../web/src/core/pages/waves-path.ts";
import { pathIn } from "../src/core/languages.ts";

const SITE = { defaultLanguage: "en", languages: ["en", "zh", "ja"] } as const;

describe("the landing page's links into a beat match the beat's paths (issue 486)", () => {
  test("a path in each language is the site's, for a beat whose default language is English", () => {
    for (const lang of SITE.languages) {
      for (const path of ["/", WAVES_PATH]) {
        expect(pathIn(path, lang)).toBe(sitePathIn(path, lang, SITE as never));
      }
    }
  });
});
