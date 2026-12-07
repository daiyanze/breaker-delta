import { describe, expect, test } from "bun:test";
import { parseDraft, readDraft } from "../src/core/desk/mail.ts";
import { STRINGS } from "../src/core/strings/index.ts";

const LANGS = ["en", "zh", "ja"] as const;
type Tables = Record<(typeof LANGS)[number], Readonly<Record<string, string>>>;

/** `design/strings/desk-mail.json`: the Mail tab's approved strings (#156). */
const approved: Tables = await Bun.file(
  `${import.meta.dir}/../../../design/strings/desk-mail.json`,
).json();

/** Keys the table holds as the file writes them. */
const SIMPLE = [
  "t6",
  "nx",
  "nxd",
  "pv",
  "ts",
  "hold",
  "wr",
  "wrd",
  "tpl",
  "tp1",
  "tp2",
  "tp3",
  "tp4",
  "td1",
  "td2",
  "td3",
  "td4",
  "to",
  "sub",
  "hl",
  "msg",
  "lk",
  "ls",
  "bl",
  "bk",
  "pvl",
  "dl",
  "dld",
  "sw",
  "sw2",
  "sw3",
  "fn",
  "fa",
  "da",
  "wk",
  "d1",
  "d2",
  "d3",
  "d4",
  "d5",
  "d6",
  "d7",
  "tz",
  "rp",
  "dc",
  "spf",
  "dkim",
  "dmarc",
  "chka",
  "sv",
  "rs",
  "rsd",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "h7",
  "em",
  "ew",
  "s1",
  "s3",
  "sb",
  "sbd",
  "c1",
  "c2",
  "c3",
  "fd",
  "fdb",
  "ex",
  "pe",
  "pd",
  "ad",
  "add",
  "ae",
  "aed",
  "ael",
  "ah",
  "a1",
  "a1d",
  "a2",
];

/** Keys whose sample value is a placeholder in the table: the file's text, the value put back. */
const SAMPLES: Record<string, Record<string, string>> = {
  nxs: { n: "1,284", zone: "Asia/Tokyo" },
  to1: { n: "1,696" },
  to2: { n: "1,284" },
  to3: { n: "412" },
  l1: { n: "1,402" },
  l2: { n: "201" },
  l3: { n: "93" },
  snd: { n: "1,696" },
  ab: { n: "3" },
  s2: { n: "14" },
  chk: { time: "07:55" },
  c4: { n: "3" },
};

const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (all, name: string) => values[name] ?? all);

describe("the Mail tab's strings (#156)", () => {
  test("every approved string is in each language's table, word for word", () => {
    const drift: string[] = [];
    for (const lang of LANGS) {
      const table = STRINGS[lang] as unknown as Record<string, string>;
      const file = approved[lang];
      for (const key of SIMPLE) {
        if (table[`mail.${key}`] !== file[key]?.trim()) drift.push(`${lang} ${key}`);
      }
      for (const [key, values] of Object.entries(SAMPLES)) {
        if (fill(table[`mail.${key}`] ?? "", values) !== file[key]?.trim()) {
          drift.push(`${lang} ${key}`);
        }
      }
      if (
        !fill(table["mail.kindNotice"] ?? "", { subject: "" }).startsWith(file.ntc?.trim() ?? "-")
      )
        drift.push(`${lang} ntc`);
    }
    expect(drift).toEqual([]);
  });
});

describe("the composer's draft (#156)", () => {
  test("the form's fields make one draft with every language", () => {
    const form = new FormData();
    form.set("template", "notice");
    form.set("to", "weekly");
    form.set("subject", "Down tonight");
    form.set("v.en.headline", "Down");
    form.set("v.ja.message", "停止します");
    form.set("v.xx.message", "dropped");
    form.set("v.en.bad-name", "dropped");
    expect(readDraft(form)).toEqual({
      template: "notice",
      to: "weekly",
      subject: "Down tonight",
      versions: { en: { headline: "Down" }, ja: { message: "停止します" } },
    });
  });

  test("an audience the desk does not offer is everyone who confirmed", () => {
    const form = new FormData();
    form.set("to", "everyone-ever");
    expect(readDraft(form).to).toBe("all");
  });

  test("the preview's query keeps only a draft's shape", () => {
    expect(parseDraft("not json")).toEqual({ template: "", to: "all", subject: "", versions: {} });
    expect(
      parseDraft(
        JSON.stringify({
          template: "letter",
          to: "morning",
          subject: 7,
          versions: { en: { message: "Hi", greeting: 3 }, de: { message: "Hallo" } },
        }),
      ),
    ).toEqual({
      template: "letter",
      to: "morning",
      subject: "",
      versions: { en: { message: "Hi" } },
    });
  });
});
