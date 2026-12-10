import { describe, expect, test } from "bun:test";
import { STRINGS } from "../src/core/strings/index.ts";

const LANGS = ["en", "zh", "ja"] as const;
type Tables = Record<(typeof LANGS)[number], Readonly<Record<string, string>>>;

/** `design/strings/desk-signin.json`: the sign-in page's approved strings, 16 in each language. */
const approved: Tables = await Bun.file(
  `${import.meta.dir}/../../../design/strings/desk-signin.json`,
).json();

/**
 * What each table key must say, from the approved strings: each simple key
 * is `signin.<its key>`, the sample values (4 tries, 14:32) as `{left}` and
 * `{time}`; the sentences that name someone are one key each, the parts
 * joined around `{account}` (`cfA` + name + `end`, name + `nl`), since
 * Japanese's `end` is empty and a table holds no empty string.
 */
function wanted(lang: (typeof LANGS)[number]): Record<string, string> {
  const a = approved[lang];
  const simple = ["bar", "lang", "open", "intro", "pw", "forgot", "local", "localx", "go", "ask"];
  const out: Record<string, string> = {};
  for (const key of simple) out[`signin.${key}`] = a[key] ?? "";
  out["signin.wrong"] = (a.wrong ?? "").replace(/(?<!\d)4(?!\d)/, "{left}");
  out["signin.many"] = (a.many ?? "").replace("14:32", "{time}");
  out["signin.cf"] = `${a.cfA}{account}${a.end}`;
  out["signin.px"] = `${a.pxA}{account}${a.end}`;
  out["signin.nl"] = `{account}${a.nl}`;
  return out;
}

function drift(tables: Tables): string[] {
  const out: string[] = [];
  for (const lang of LANGS) {
    for (const [key, want] of Object.entries(wanted(lang))) {
      const text = tables[lang][key];
      if (text !== want) out.push(`${lang}: ${key} is ${JSON.stringify(text)}, approved "${want}"`);
    }
  }
  return out;
}

describe("the sign-in page's approved strings (issue 152)", () => {
  test("all 16 are in each language's table", () => {
    for (const lang of LANGS) expect(Object.keys(approved[lang]).length).toBe(16);
    // Every approved key is used: the 16 make 15 table keys (`end` joins two).
    const used = new Set(["cfA", "pxA", "end", "nl", "wrong", "many"]);
    for (const key of Object.keys(approved.en)) {
      expect(
        used.has(key) || STRINGS.en[`signin.${key}` as keyof typeof STRINGS.en] !== undefined,
      ).toBe(true);
    }
    expect(drift(STRINGS)).toEqual([]);
  });

  test("a missing one or changed words are caught", () => {
    const { "signin.go": _gone, ...en } = STRINGS.en;
    expect(
      drift({ en, zh: { ...STRINGS.zh, "signin.ask": "请让管理员把你加上。" }, ja: STRINGS.ja }),
    ).toEqual([
      'en: signin.go is undefined, approved "Go to the desk"',
      'zh: signin.ask is "请让管理员把你加上。", approved "请让运行这个站点的人在设置里把你加上。"',
    ]);
  });
});
