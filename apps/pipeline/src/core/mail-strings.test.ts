import { describe, expect, test } from "bun:test";
import { SettingsSchema } from "@bd/contracts";
import { confirmEmail } from "./mail.ts";
import { MAIL_STRINGS } from "./mail-strings.ts";

// #273: the emails' string table has an entry for every language of the
// `languages` setting's default, each with every key, and the template shows
// that entry's text.

const LANGUAGES = SettingsSchema.shape.languages.parse(undefined);
const table = MAIL_STRINGS as unknown as Readonly<Record<string, Readonly<Record<string, string>>>>;
const KEYS = [...new Set(Object.values(table).flatMap((entry) => Object.keys(entry)))].sort();

describe("the emails' string table (issue 273)", () => {
  test("an entry for each language of the languages setting's default, every key filled", () => {
    for (const lang of LANGUAGES) {
      const entry = table[lang];
      expect({ lang, has: entry !== undefined }).toEqual({ lang, has: true });
      for (const key of KEYS) {
        expect({ lang, key, filled: (entry?.[key] ?? "").trim() !== "" }).toEqual({
          lang,
          key,
          filled: true,
        });
      }
    }
  });

  test("the confirm email shows the reader's entry", async () => {
    for (const lang of LANGUAGES) {
      const { html, text } = await confirmEmail({
        lang,
        siteName: "Breaker Delta",
        origin: "https://breakerdelta.example",
        href: "https://breakerdelta.example/confirm?t=abc",
      });
      const entry = MAIL_STRINGS[lang];
      expect(html).toContain(`<html lang="${lang}"`);
      for (const key of ["title", "text", "button", "note", "footer"] as const) {
        expect(text).toContain(entry[key]);
      }
      expect(html).toContain(entry.preview);
      expect(html).toContain("https://breakerdelta.example/confirm?t=abc");
      expect(text).toContain("breakerdelta.example");
    }
  });
});
