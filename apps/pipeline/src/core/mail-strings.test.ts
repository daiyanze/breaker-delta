import { describe, expect, test } from "bun:test";
import { SettingsSchema } from "@bd/contracts";
import { confirmEmail } from "./mail.ts";
import { fill, MAIL_STRINGS } from "./mail-strings.ts";

// #273, #143: the emails' string table has an entry for every language of the
// `languages` setting's default, each with every key, and the confirm email
// shows that entry's text.

const LANGUAGES = SettingsSchema.shape.languages.parse(undefined);

/** Every leaf of an entry, as "group.key" -> text. */
function leaves(value: unknown, path = ""): Record<string, string> {
  if (typeof value === "string") return { [path]: value };
  return Object.assign(
    {},
    ...Object.entries(value as object).map(([k, v]) => leaves(v, path ? `${path}.${k}` : k)),
  );
}
const table = MAIL_STRINGS as unknown as Record<string, unknown>;
const KEYS = [
  ...new Set(Object.values(table).flatMap((entry) => Object.keys(leaves(entry)))),
].sort();

describe("the emails' string table (issues 273 and 143)", () => {
  test("an entry for each language of the languages setting's default, every key filled", () => {
    for (const lang of LANGUAGES) {
      const entry = table[lang];
      expect({ lang, has: entry !== undefined }).toEqual({ lang, has: true });
      const own = leaves(entry ?? {});
      for (const key of KEYS) {
        expect({ lang, key, filled: (own[key] ?? "").trim() !== "" }).toEqual({
          lang,
          key,
          filled: true,
        });
      }
    }
  });

  test("an entry's placeholders are the same in every language", () => {
    const names = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    const en = leaves(table.en);
    for (const lang of LANGUAGES) {
      const own = leaves(table[lang]);
      for (const key of KEYS)
        expect({ key, lang, n: names(own[key] ?? "") }).toEqual({
          key,
          lang,
          n: names(en[key] ?? ""),
        });
    }
  });

  test("fill writes each placeholder and leaves an unknown one", () => {
    expect(fill("{n} waves, {x}", { n: 3 })).toBe("3 waves, {x}");
  });

  test("the confirm email shows the reader's entry", async () => {
    for (const lang of LANGUAGES) {
      const { html, text } = await confirmEmail({
        lang,
        siteName: "Breaker Delta",
        origin: "https://breakerdelta.example",
        href: "https://breakerdelta.example/confirm?t=abc",
        unsubscribeHref: "https://breakerdelta.example/stop?t=abc",
        hours: 72,
      });
      const entry = MAIL_STRINGS[lang];
      expect(html).toContain(`<html lang="${lang}"`);
      for (const key of ["title", "text", "button", "footer"] as const) {
        expect(text).toContain(entry[key]);
      }
      // The note states the link's life: the pendingDeleteHours setting.
      expect(entry.note).toContain("{hours}");
      expect(text).toContain(fill(entry.note, { hours: 72 }));
      expect(text).toContain(entry.unsubscribe);
      expect(html).toContain(entry.preview);
      expect(html).toContain("https://breakerdelta.example/confirm?t=abc");
      expect(text).toContain("https://breakerdelta.example/stop?t=abc");
    }
  });
});
