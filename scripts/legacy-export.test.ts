/** The pre-1.0 export (ADR 0029): synthetic old editions, grouped and named as the old site did. */
import { describe, expect, test } from "bun:test";
import { exportLegacy, slugify } from "./legacy-export.ts";

const ed = (name: string, items: object[], extra: object = {}) => ({
  name,
  text: JSON.stringify({ date: name.slice(0, 10), items, ...extra }),
});
const item = (title: string, links: string[] = []) => ({
  title,
  body: `${title} body`,
  links,
  sources: ["a name the old model wrote"],
  level: "must",
  i18n: { en: { title: `${title} (en)`, body: "en body" } },
});

describe("legacy export", () => {
  test("orders editions pilot < morning < evening within a day, whatever the file order", () => {
    const out = exportLegacy(
      [
        ed("2026-11-12-evening.json", [item("C")]),
        ed("2026-11-12-morning.json", [item("B")]),
        ed("2026-11-11-pilot.json", [item("A")], { published_at: "2026-11-11T13:00:00+09:00" }),
      ],
      [],
    );
    expect(out.editions).toEqual([
      { id: "2026-11-11-pilot", slot: "20261111T0400", at: Date.parse("2026-11-11T04:00:00Z") },
      { id: "2026-11-12-morning", slot: "20261111T2100", at: Date.parse("2026-11-11T21:00:00Z") },
      { id: "2026-11-12-evening", slot: "20261112T0900", at: Date.parse("2026-11-12T09:00:00Z") },
    ]);
    expect(out.topics.map((t) => t.slug)).toEqual(["a", "b", "c"]);
  });

  test("groups by the old arcs and by six shared tokens with a ledger name", () => {
    const ledger = [{ name: "One Two Three Four Five Six Seven" }];
    const out = exportLegacy(
      [
        ed("2026-11-12-morning.json", [
          item("Anthropic files"),
          item("one two three four five six again"),
          item("one two three four five only"),
        ]),
        ed("2026-11-12-evening.json", [item("英伟达 news"), item("More on Anthropic")]),
        ed("2026-11-13-morning.json", [item("Nvidia board")]),
      ],
      ledger,
    );
    expect(out.topics.map((t) => [t.key, t.slug, t.appearances.length])).toEqual([
      ["arc:anthropic", "anthropic-files", 2],
      ["led:One Two Three Four Five Six Seven", "one-two-three-four-five-six-again", 1],
      ["own:one two three four five only", "one-two-three-four-five-only", 1],
      ["arc:nvidia", "英伟达-news", 2],
    ]);
  });

  test("a taken or reserved slug gets a number, as the old site did", () => {
    const out = exportLegacy(
      [ed("2026-11-12-morning.json", [item("Same"), item("same!"), item("Archive")])],
      [],
    );
    expect(out.topics.map((t) => t.slug)).toEqual(["same", "same-2", "archive-2"]);
  });

  test("a title the old site's slug loop never ended on is refused, not looped on", () => {
    expect(() => exportLegacy([ed("2026-11-12-morning.json", [item("Edition 1")])], [])).toThrow(
      "old slug the old site could not have made: edition-1",
    );
  });

  test("keeps the texts and links, drops the old source names, level and plugins", () => {
    const out = exportLegacy(
      [ed("2026-11-12-morning.json", [item("X", ["https://a.test/1", "https://a.test/1"])])],
      [],
    );
    expect(out.topics[0]?.appearances).toEqual([
      {
        edition: "2026-11-12-morning",
        texts: [
          { lang: "zh", title: "X", body: "X body" },
          { lang: "en", title: "X (en)", body: "en body" },
        ],
        links: ["https://a.test/1"],
      },
    ]);
    expect(JSON.stringify(out)).not.toContain("a name the old model wrote");
  });

  test("slugify keeps CJK, cuts at 48 characters, falls back when empty", () => {
    expect(slugify("United 航空禁 AI agent 订票", "t01")).toBe("united-航空禁-ai-agent-订票");
    expect(slugify("!!!", "t07")).toBe("t07");
    expect([...slugify("a".repeat(60), "x")].length).toBe(48);
  });
});
