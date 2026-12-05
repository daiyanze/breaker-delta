import { describe, expect, test } from "bun:test";
import { translator } from "../strings/index.ts";
import {
  CORRECTIONS_EMAIL,
  longDate,
  PRIVACY_EMAIL,
  privacySections,
  termsSections,
  UPDATED,
} from "./text.tsx";

describe("the text pages (issue 150)", () => {
  test("the date updated is written in full in each language", () => {
    expect(UPDATED).toBe("2026-12-05");
    expect(longDate(UPDATED, "en")).toBe("December 5, 2026");
    expect(longDate(UPDATED, "zh")).toBe("2026年12月5日");
    expect(longDate(UPDATED, "ja")).toBe("2026年12月5日");
  });

  test("each page's address is a mail link inside its sentence, in every language", () => {
    for (const lang of ["en", "zh", "ja"] as const) {
      const t = translator(lang);
      for (const [sections, email] of [
        [privacySections(t), PRIVACY_EMAIL],
        [termsSections(t), CORRECTIONS_EMAIL],
      ] as const) {
        const links = sections
          .flatMap((s) => s.body)
          .flatMap((b) => (Array.isArray(b) ? b : []))
          .filter((p) => typeof p === "object" && "href" in p);
        expect({ lang, links }).toEqual({
          lang,
          links: [{ text: email, href: `mailto:${email}` }],
        });
      }
    }
  });

  test("the privacy page states the real retention periods", () => {
    const text = JSON.stringify(privacySections(translator("en")));
    for (const period of ["within 30 days", "after 48 hours", "after 14 days"]) {
      expect(text).toContain(period);
    }
  });
});
