import { describe, expect, test } from "bun:test";
import { type StringKey, translator } from "../strings/index.ts";
import { ECHOES_PATH, echoesLinkText, sourceLine } from "./classifieds.tsx";
import { SECTIONS } from "./masthead.tsx";

const t = translator("en");

describe("the link to the Echoes page", () => {
  test("goes where the masthead's does", () => {
    expect(SECTIONS.find((s) => s.section === "echoes")?.path).toBe(ECHOES_PATH);
  });

  test("names how many echoes there are: many, one, none", () => {
    expect(echoesLinkText(214, t)).toBe("Read all 214 echoes");
    expect(echoesLinkText(1, t)).toBe("Read the one echo");
    expect(echoesLinkText(0, t)).toBe("Open the echoes");
  });
});

describe("a box's source line", () => {
  const now = "2026-11-19T14:00:00+09:00";
  const at = (firstSeenAt: string) => ({ groupName: "Hacker News", firstSeenAt });

  test("the source and the time in the site's time zone", () => {
    expect(sourceLine(at("2026-11-19T13:42:00+09:00"), now, "en", "Asia/Tokyo", t)).toBe(
      "Hacker News, 13:42",
    );
    expect(sourceLine(at("2026-11-19T04:42:00Z"), now, "en", "Asia/Tokyo", t)).toBe(
      "Hacker News, 13:42",
    );
  });

  test("with the day when it is not the edition's, in the site's time zone", () => {
    expect(sourceLine(at("2026-11-18T23:59:00+09:00"), now, "en", "Asia/Tokyo", t)).toBe(
      "Hacker News, Nov 18, 23:59",
    );
    // The edition's day is Nov 19 in both zones; in UTC this echo is still of Nov 18.
    const early = at("2026-11-19T08:30:00+09:00");
    expect(sourceLine(early, now, "en", "Asia/Tokyo", t)).toBe("Hacker News, 08:30");
    expect(sourceLine(early, now, "en", "UTC", t)).toBe("Hacker News, Nov 18, 23:30");
    expect(sourceLine(early, now, "zh", "UTC", translator("zh"))).toBe(
      "Hacker News，11月18日 23:30",
    );
    expect(sourceLine(early, now, "ja", "UTC", translator("ja"))).toBe(
      "Hacker News、11月18日 23:30",
    );
  });
});

describe("its strings", () => {
  // `waveThreshold` is a setting (3 by default), so no text may say that two sources make a wave.
  test("no line says how many sources make a wave", () => {
    const keys: StringKey[] = [
      "classifieds.note",
      "classifieds.seeks",
      "classifieds.seeks.sun",
      "classifieds.seeks.inverse",
    ];
    for (const key of keys) {
      expect(t(key)).not.toContain("wave");
      expect(translator("zh")(key)).not.toContain("浪");
      expect(translator("ja")(key)).not.toContain("波");
    }
  });
});
