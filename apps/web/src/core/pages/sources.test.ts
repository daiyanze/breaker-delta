import { describe, expect, test } from "bun:test";
// The site first: the pages import each other in a cycle that only settles
// when entered from the site.
import "../site.ts";
import { translator } from "../strings/index.ts";
import { echoRow } from "./sources.tsx";

const meta = {
  siteName: "Breaker Delta",
  languages: ["en"],
  defaultLanguage: "en",
  timeZone: "UTC",
  lastRunAt: "2026-12-06T02:07:00Z",
} as unknown as Parameters<typeof echoRow>[1];

const echo = (shortTitles: { lang: "en"; text: string }[]) =>
  ({
    id: "e1",
    groupId: "g1",
    groupName: "Group",
    url: "https://example.com/a",
    title: { lang: "en", text: "A title" },
    firstSeenAt: "2026-12-06T01:00:00Z",
    wave: { slug: "a-wave", shortTitles, height: 41.6 },
  }) as unknown as Parameters<typeof echoRow>[0];

describe("a source group's echoes, issue 248", () => {
  test("an echo in a wave with no short title yet says it is part of a wave", () => {
    const row = echoRow(echo([]), meta, "en", translator("en"));
    expect(row.note).toBe("Part of a wave, 42");
  });

  test("an echo in a titled wave names it", () => {
    const row = echoRow(echo([{ lang: "en", text: "Chips" }]), meta, "en", translator("en"));
    expect(row.note).toBe("Part of Chips, 42");
  });
});
