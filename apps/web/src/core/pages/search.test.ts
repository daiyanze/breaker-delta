import { describe, expect, test } from "bun:test";
import { translator } from "../strings/index.ts";
import { countList, sectionOf, waveTitle } from "./search.tsx";

const headline = (start: number, end: number, lang = "en") => ({
  field: "headline" as const,
  lang,
  start,
  end,
});

describe("search page helpers, issue 142", () => {
  test("a model headline in the page's language carries its headline marks", () => {
    const title = waveTitle(
      {
        headlines: [
          { lang: "en", text: "Chip ban widens" },
          { lang: "ja", text: "チップ禁止拡大" },
        ],
        sourceHeadline: { lang: "en", text: "Chips: the ban widens" },
        matches: [
          headline(0, 4),
          headline(0, 3, "ja"),
          { field: "summary", lang: "en", start: 1, end: 2 },
        ],
      },
      "en",
    );
    expect(title).toEqual({ text: "Chip ban widens", lang: "en", marks: [{ start: 0, end: 4 }] });
  });

  test("the source's headline carries marks only when the wave has no headline", () => {
    const sourceHeadline = { lang: "en", text: "Chips: the ban widens" };
    // No headline at all: the source's own was searched.
    expect(
      waveTitle({ headlines: [], sourceHeadline, matches: [headline(0, 4)] }, "zh").marks,
    ).toEqual([{ start: 0, end: 4 }]);
    // A headline in another language only: that was searched, not the source's.
    expect(
      waveTitle(
        { headlines: [{ lang: "en", text: "Bans" }], sourceHeadline, matches: [headline(0, 4)] },
        "zh",
      ),
    ).toEqual({ text: sourceHeadline.text, lang: "en", marks: [] });
  });

  test("counts in one sentence, one and many", () => {
    const t = translator("en");
    expect(countList({ waves: 1, echoes: 0, sources: 2 }, t)).toBe(
      "1 wave, 0 echoes and 2 sources",
    );
    expect(countList({ waves: 0, echoes: 1, sources: 1 }, t)).toBe("0 waves, 1 echo and 1 source");
  });

  test("a section filter is one of the three, else every section", () => {
    const at = (q: string) => sectionOf(new URL(`http://x/search?q=a${q}`));
    expect([at("&in=waves"), at("&in=echoes"), at("&in=sources")]).toEqual([
      "waves",
      "echoes",
      "sources",
    ]);
    expect([at(""), at("&in=all"), at("&in=WAVES")]).toEqual([null, null, null]);
  });
});
