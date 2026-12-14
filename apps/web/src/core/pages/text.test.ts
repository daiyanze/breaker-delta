import { describe, expect, test } from "bun:test";
import { translator } from "../strings/index.ts";
import { longDate, privacySections, termsSections, UPDATED, updatedDay } from "./text.tsx";

const HOST = "site.example.org";
const PRIVACY_EMAIL = "privacy@site.example.org";
const CORRECTIONS_EMAIL = "corrections@site.example.org";
const KEEP = {
  unsubscribedDeleteDays: 30,
  pendingDeleteHours: 48,
  mailBouncesToStop: 3,
  privacyEmail: PRIVACY_EMAIL,
};

describe("the text pages (issue 150)", () => {
  test("the date updated is written in full in each language", () => {
    expect(UPDATED).toBe("2026-12-06");
    expect(longDate(UPDATED, "en")).toBe("December 6, 2026");
    expect(longDate(UPDATED, "zh")).toBe("2026年12月6日");
    expect(longDate(UPDATED, "ja")).toBe("2026年12月6日");
  });

  test("Last updated moves to the day a stated setting changed, never before the text's day (issue 467)", () => {
    expect(updatedDay(null)).toBe(UPDATED);
    expect(updatedDay("2026-12-20T09:00:00+09:00")).toBe("2026-12-20");
    expect(updatedDay("2026-11-30T23:59:00+09:00")).toBe(UPDATED);
  });

  test("each page's address is a mail link inside its sentence, in every language", () => {
    for (const lang of ["en", "zh", "ja"] as const) {
      const t = translator(lang);
      for (const [sections, email] of [
        [privacySections(t, HOST, undefined, KEEP), PRIVACY_EMAIL],
        [termsSections(t, CORRECTIONS_EMAIL), CORRECTIONS_EMAIL],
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

  test("with no address set, neither page names one: never another operator's mailbox", () => {
    for (const lang of ["en", "zh", "ja"] as const) {
      const t = translator(lang);
      for (const sections of [privacySections(t, HOST), termsSections(t)]) {
        const text = JSON.stringify(sections);
        expect({ lang, mailto: text.includes("mailto:"), at: /\S@\S/.test(text) }).toEqual({
          lang,
          mailto: false,
          at: false,
        });
      }
    }
  });

  test("the privacy page states the real retention periods", () => {
    const text = JSON.stringify(privacySections(translator("en"), HOST));
    for (const period of ["within 30 days", "after 48 hours", "after 14 days"]) {
      expect(text).toContain(period);
    }
  });

  test("the privacy page states the settings' periods and bounce limit, not fixed ones (issue 467)", () => {
    const keep = {
      unsubscribedDeleteDays: 7,
      pendingDeleteHours: 24,
      mailBouncesToStop: 5,
      privacyEmail: "",
    };
    for (const [lang, expected] of [
      ["en", ["within 7 days", "after 24 hours", "after 5 in a row"]],
      ["zh", ["退订后 7 天内删除", "在 24 小时后删除", "连续退回 5 次后"]],
      ["ja", ["やめてから 7 日以内", "24 時間後に削除", "5 回続いたら"]],
    ] as const) {
      const text = JSON.stringify(privacySections(translator(lang), HOST, undefined, keep));
      for (const part of expected)
        expect({ lang, has: text.includes(part) }).toEqual({ lang, has: true });
      expect(text).not.toMatch(/\{(days|hours|bounces)\}/);
    }
  });

  test("What we keep names the delivery record and the bounce count, in every language", () => {
    for (const lang of ["en", "zh", "ja"] as const) {
      const t = translator(lang);
      const keep = JSON.stringify(privacySections(t, HOST).find((s) => s.id === "keep"));
      expect(keep).toContain(t("privacy.keep.mail.lead"));
      expect(keep).toContain(t("privacy.keep.mail", { bounces: "3" }));
    }
    const en = JSON.stringify(privacySections(translator("en"), HOST));
    expect(en).toContain("delivered or bounced");
    expect(en).toContain("after 3 in a row");
  });

  test("the privacy page says which visit counters run, and that only Google Analytics asks (issue 155)", () => {
    const off = JSON.stringify(privacySections(translator("en"), HOST));
    expect(off).toContain("loads no visitor statistics");
    expect(off).not.toContain("Umami");
    const counters = JSON.stringify(
      privacySections(translator("en"), HOST, {
        googleAnalytics: null,
        umami: "u",
        plausible: null,
      }),
    );
    expect(counters).toContain("Umami and Plausible");
    expect(counters).toContain("The visit counters it uses set none either.");
    const ga = JSON.stringify(
      privacySections(translator("en"), HOST, {
        googleAnalytics: "G-X1234",
        umami: null,
        plausible: null,
      }),
    );
    expect(ga).toContain("loads only after you choose Allow");
    expect(ga).toContain("remembered in your browser for 6 months");
    expect(ga).toContain("unless you say yes to Google Analytics");
  });

  test("the copies section names the address the page is served from, in every language (issue 478)", () => {
    for (const lang of ["en", "zh", "ja"] as const) {
      const sections = privacySections(translator(lang), "ai-tech.example.org");
      const copies = JSON.stringify(sections.find((s) => s.id === "copies"));
      expect(copies).toContain("ai-tech.example.org");
      expect(copies).not.toContain("breakerdelta.com");
      expect(copies).not.toContain("{host}");
    }
  });

  test("news images on: the privacy page says publishers see the address, the terms how to take one down (ADR 0031)", () => {
    for (const lang of ["en", "zh", "ja"] as const) {
      const t = translator(lang);
      const others = (images: boolean) =>
        JSON.stringify(
          privacySections(t, HOST, undefined, KEEP, images).find((s) => s.id === "others"),
        );
      expect(others(true)).toContain(t("privacy.others.images"));
      expect(others(false)).not.toContain(t("privacy.others.images"));
      const ids = (images: boolean, email = CORRECTIONS_EMAIL) =>
        termsSections(t, email, images).map((s) => s.id);
      expect(ids(true)).toContain("images");
      expect(ids(false)).not.toContain("images");
      const on = JSON.stringify(
        termsSections(t, CORRECTIONS_EMAIL, true).find((s) => s.id === "images"),
      );
      expect(on).toContain(`mailto:${CORRECTIONS_EMAIL}`);
      const none = JSON.stringify(termsSections(t, "", true).find((s) => s.id === "images"));
      expect(none).not.toContain("mailto:");
    }
  });
});
