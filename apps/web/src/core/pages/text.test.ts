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
    expect(UPDATED).toBe("2026-12-06");
    expect(longDate(UPDATED, "en")).toBe("December 6, 2026");
    expect(longDate(UPDATED, "zh")).toBe("2026年12月6日");
    expect(longDate(UPDATED, "ja")).toBe("2026年12月6日");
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

  test("What we keep names the delivery record and the bounce count, in every language", () => {
    for (const lang of ["en", "zh", "ja"] as const) {
      const t = translator(lang);
      const keep = JSON.stringify(privacySections(t).find((s) => s.id === "keep"));
      expect(keep).toContain(t("privacy.keep.mail.lead"));
      expect(keep).toContain(t("privacy.keep.mail"));
    }
    const en = JSON.stringify(privacySections(translator("en")));
    expect(en).toContain("delivered or bounced");
    expect(en).toContain("after 3 in a row");
  });

  test("the privacy page says which visit counters run, and that only Google Analytics asks (issue 155)", () => {
    const off = JSON.stringify(privacySections(translator("en")));
    expect(off).toContain("loads no visitor statistics");
    expect(off).not.toContain("Umami");
    const counters = JSON.stringify(
      privacySections(translator("en"), { googleAnalytics: null, umami: "u", plausible: null }),
    );
    expect(counters).toContain("Umami and Plausible");
    expect(counters).toContain("The visit counters it uses set none either.");
    const ga = JSON.stringify(
      privacySections(translator("en"), {
        googleAnalytics: "G-X1234",
        umami: null,
        plausible: null,
      }),
    );
    expect(ga).toContain("loads only after you choose Allow");
    expect(ga).toContain("remembered in your browser for 6 months");
    expect(ga).toContain("unless you say yes to Google Analytics");
  });
});
