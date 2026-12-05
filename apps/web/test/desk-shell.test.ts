import { describe, expect, test } from "bun:test";
import { STRINGS } from "../src/core/strings/index.ts";

const LANGS = ["en", "zh", "ja"] as const;
type Tables = Record<(typeof LANGS)[number], Readonly<Record<string, string>>>;

/** `design/strings/desk-shell.json`: the desk's approved strings, 102 in each language. */
const approved: Tables = await Bun.file(
  `${import.meta.dir}/../../../design/strings/desk-shell.json`,
).json();

/**
 * Where the tables leave the approved strings: each is `desk.<its key>`,
 * the approved text as given, except that a sample value on the board (a
 * count, a date, `[ACCOUNT]`) may be a `{name}`.
 */
function drift(tables: Tables): string[] {
  const slot = "(\\[[A-Z]+\\]|[^\\n]{0,8}\\d[^\\n]{0,8})";
  const out: string[] = [];
  for (const lang of LANGS) {
    for (const [key, want] of Object.entries(approved[lang])) {
      const text = tables[lang][`desk.${key}`];
      if (text === undefined) {
        out.push(`${lang}: no desk.${key}`);
        continue;
      }
      const parts = text
        .split(/\{\w+\}/)
        .map((p) => p.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      if (!new RegExp(`^${parts.join(`\\s*${slot}\\s*`)}$`, "u").test(want)) {
        out.push(`${lang}: desk.${key} is "${text}", approved "${want}"`);
      }
    }
  }
  return out;
}

describe("the desk's approved strings (#139)", () => {
  test("all 102 are in each language's table", () => {
    for (const lang of LANGS) expect(Object.keys(approved[lang]).length).toBe(102);
    expect(drift(STRINGS)).toEqual([]);
  });

  test("a missing one, changed words or a {name} for words are caught", () => {
    const { "desk.sub": _gone, ...en } = STRINGS.en;
    expect(
      drift({
        en,
        zh: { ...STRINGS.zh, "desk.back": "回到网站" },
        ja: { ...STRINGS.ja, "desk.rvTopic": "{topic}" },
      }),
    ).toEqual([
      "en: no desk.sub",
      'zh: desk.back is "回到网站", approved "回到站点"',
      'ja: desk.rvTopic is "{topic}", approved "セキュリティ機関がオープンソースの AI ハッキングツールに警告"',
    ]);
  });
});
