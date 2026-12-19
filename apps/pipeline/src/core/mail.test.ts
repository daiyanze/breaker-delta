import { describe, expect, test } from "bun:test";
import type {
  Edition,
  EditionList,
  RankRow,
  ReadQueries,
  SiteMeta,
  TopicLookup,
} from "@bd/contracts";
import { morningEmail, weeklyEmail } from "./mail.ts";

// #143: what the morning and weekly editions read, and the fact gate.

const TZ = "UTC";
/** Monday 23 November 2026, 08:00 UTC: a weekly send. */
const MONDAY = Date.parse("2026-11-23T08:00:00Z");

const row = (slug: string, height: number, extra: Partial<RankRow> = {}): RankRow => ({
  slug,
  headlines: [{ lang: "en", text: `Model headline of ${slug}` }],
  shortTitles: [],
  sourceHeadline: { lang: "en", text: `Source headline of ${slug}` },
  rank: 1,
  height,
  change24h: 10,
  sourceCount: 3,
  echoCount: 9,
  state: "up",
  formedAt: "2026-11-16T00:00:00Z",
  trend: [height],
  image: null,
  event: null,
  category: null,
  ...extra,
});

function edition(
  day: string,
  formedToday: number,
  ranking: RankRow[],
  extra: Partial<Edition> = {},
): Edition {
  return {
    slot: `${day.replace(/-/g, "")}T0700`,
    startsAt: `${day}T07:00:00Z`,
    label: "07:00",
    seaState: "calm",
    waveCount: ranking.length,
    formedToday,
    ranking,
    tideTable: [],
    early: [],
    ...extra,
  };
}

/** Summaries: slug -> labels; a slug not listed has no summary. */
function fake(
  byDay: Record<string, Edition>,
  summaries: Record<string, string[]> = {},
): ReadQueries {
  const latest = Object.keys(byDay).sort().at(-1) as string;
  const topic = async (slug: string): Promise<TopicLookup | null> => {
    const labels = summaries[slug];
    const summary =
      labels === undefined
        ? { status: "none" as const, reason: "pending" as const, expectedAt: null }
        : {
            status: "published" as const,
            version: 1,
            publishedAt: "2026-11-20T00:00:00Z",
            labels: labels as ("unverified" | "source_text_not_read")[],
            texts: [
              { lang: "en" as const, title: `Summary title ${slug}`, body: `Summary body ${slug}` },
            ],
            evidenceEchoIds: ["e1"],
            writer: "model",
            reason: [{ lang: "en" as const, text: "new" }],
          };
    return { kind: "topic", topic: { summary } } as unknown as TopicLookup;
  };
  return {
    siteMeta: async () =>
      ({
        timeZone: TZ,
        defaultLanguage: "en",
        languages: ["en", "zh", "ja"],
      }) as unknown as SiteMeta,
    edition: async (opts?: { slot?: string }) =>
      opts?.slot
        ? (Object.values(byDay).find((e) => e.slot === opts.slot) ?? null)
        : (byDay[latest] ?? null),
    editionList: async (opts?: { day?: string }) => {
      const e = opts?.day ? byDay[opts.day] : undefined;
      return e
        ? ({
            day: opts?.day,
            days: [],
            slots: [
              {
                slot: e.slot,
                startsAt: e.startsAt,
                label: e.label,
                status: "printed",
                waveCount: 0,
                top: [],
              },
            ],
          } as unknown as EditionList)
        : null;
    },
    topic,
  } as unknown as ReadQueries;
}

const BASE = {
  lang: "en" as const,
  siteName: "Breaker Delta",
  origin: "https://bd.test",
  unsubscribeHref: "https://bd.test/stop",
};

describe("the weekly edition (issue 143)", () => {
  const week = {
    "2026-11-16": edition("2026-11-16", 3, [row("a", 120), row("b", 50)]),
    "2026-11-19": edition("2026-11-19", 7, [row("a", 196), row("c", 90)]),
    "2026-11-22": edition("2026-11-22", 2, [row("a", 150)]),
  };

  test("counts the waves formed on each of the seven days, Monday to Sunday", async () => {
    const { text } = await weeklyEmail({
      ...BASE,
      queries: fake(week),
      now: MONDAY,
      dailyHref: "https://bd.test/d",
    });
    expect(text).toContain("Waves formed this week: 12. Still up: 1.");
    expect(text).toContain("Thursday was the roughest day, with 7 new waves.");
    expect(text).toContain("The week of November 16 to November 22.");
    for (const name of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"])
      expect(text).toContain(name);
  });

  test("lists the tallest waves by their peak, with the peak's day and whether they are still up", async () => {
    const { text } = await weeklyEmail({
      ...BASE,
      queries: fake(week),
      now: MONDAY,
      dailyHref: "https://bd.test/d",
    });
    const a = text.indexOf("Source headline of a");
    const c = text.indexOf("Source headline of c");
    const b = text.indexOf("Source headline of b");
    expect(a).toBeGreaterThan(-1);
    expect(a < c && c < b).toBe(true);
    expect(text).toContain("Peaked Thursday. Still up.");
    expect(text).toContain("Peaked Monday. Went flat.");
  });

  test("lists as many of the tallest as weeklyMailWaves says", async () => {
    const { text } = await weeklyEmail({
      ...BASE,
      queries: fake(week),
      now: MONDAY,
      dailyHref: "https://bd.test/d",
      waves: 2,
    });
    expect(text).toContain("Source headline of a");
    expect(text).toContain("Source headline of c");
    expect(text).not.toContain("Source headline of b");
  });
});

describe("the morning edition and the fact gate (issue 143)", () => {
  const today = {
    "2026-11-20": edition("2026-11-20", 2, [row("top", 196), row("u", 120), row("v", 90)]),
  };
  const now = Date.parse("2026-11-20T08:00:00Z");

  test("a verified summary shows, with the model's headline", async () => {
    const { text } = await morningEmail({
      ...BASE,
      queries: fake(today, { top: [] }),
      now,
      weeklyHref: "https://bd.test/w",
    });
    expect(text).toContain("Model headline of top");
    expect(text).toContain("Summary body top");
    expect(text).toContain("A model wrote this summary.");
    expect(text).toContain("3 waves up, 2 new today");
    expect(text).not.toContain("went flat overnight");
  });

  test("a summary labelled unverified is left out, and so is the headline written from it", async () => {
    const { html, text } = await morningEmail({
      ...BASE,
      queries: fake(today, { top: ["unverified"], u: ["unverified", "source_text_not_read"] }),
      now,
      weeklyHref: "https://bd.test/w",
    });
    for (const out of [html, text]) {
      expect(out).not.toContain("Summary body top");
      expect(out).not.toContain("Summary title");
      expect(out).not.toContain("Model headline of top");
      expect(out).not.toContain("Model headline of u");
      expect(out).not.toContain("A model wrote this summary.");
    }
    expect(text).toContain("Source headline of top");
    expect(text).toContain("Source headline of u");
  });

  test("a topic with no summary is named by its source's headline", async () => {
    const { text } = await morningEmail({
      ...BASE,
      queries: fake(today),
      now,
      weeklyHref: "https://bd.test/w",
    });
    expect(text).toContain("Source headline of top");
    expect(text).not.toContain("Model headline of top");
  });

  test("Also up calls a wave rising or falling only past the risingPercent24h setting", async () => {
    const day = {
      "2026-11-20": edition("2026-11-20", 2, [
        row("top", 196),
        row("small", 120, { change24h: 6 }),
        row("big", 90, { change24h: 60 }),
        row("down", 80, { change24h: -55 }),
      ]),
    };
    const run = (risingPercent24h?: number) =>
      morningEmail({
        ...BASE,
        queries: fake(day),
        now,
        weeklyHref: "https://bd.test/w",
        ...(risingPercent24h === undefined ? {} : { risingPercent24h }),
      });
    const line = (text: string, slug: string) =>
      text
        .slice(text.indexOf(`Source headline of ${slug}`))
        .split("\n")
        .slice(0, 3)
        .join(" ");
    const byDefault = (await run()).text;
    expect(line(byDefault, "small")).toContain("Steady.");
    expect(line(byDefault, "big")).toContain("Rising.");
    expect(line(byDefault, "down")).toContain("Falling.");
    const low = (await run(5)).text;
    expect(line(low, "small")).toContain("Rising.");
  });
});

describe("an edition with nothing in it (#83)", () => {
  const morning = (byDay: Record<string, Edition>) =>
    morningEmail({ ...BASE, queries: fake(byDay), now: MONDAY, weeklyHref: "https://bd.test/w" });
  const weekly = (byDay: Record<string, Edition>) =>
    weeklyEmail({ ...BASE, queries: fake(byDay), now: MONDAY, dailyHref: "https://bd.test/d" });

  test("morning: empty with no wave up; not empty with one", async () => {
    expect((await morning({ "2026-11-23": edition("2026-11-23", 0, []) })).empty).toBe(true);
    expect((await morning({ "2026-11-23": edition("2026-11-23", 1, [row("a", 50)]) })).empty).toBe(
      false,
    );
  });

  test("weekly: empty with no wave all week; not empty with a wave on one day", async () => {
    expect((await weekly({ "2026-11-17": edition("2026-11-17", 0, []) })).empty).toBe(true);
    expect((await weekly({ "2026-11-17": edition("2026-11-17", 1, [row("a", 50)]) })).empty).toBe(
      false,
    );
  });
});

describe("early signals at the end of the morning edition (issue 677)", () => {
  const now = Date.parse("2026-11-20T08:00:00Z");
  const signal = {
    id: "s1",
    sourceHeadline: { lang: "en", text: "A lab posts a small speech model" },
    url: "https://lab.example/speech",
    groupName: "Official blogs",
    firstSeenAt: "2026-11-20T06:40:00Z",
    sourceCount: 1,
    echoCount: 2,
    score: 78,
    event: null,
  };
  const run = (early: Edition["early"]) =>
    morningEmail({
      ...BASE,
      queries: fake({
        "2026-11-20": edition("2026-11-20", 1, [row("top", 196), row("u", 120)], { early }),
      }),
      now,
      weeklyHref: "https://bd.test/w",
    });

  test("listed after Also up, unconfirmed, linking to the echo", async () => {
    const { html, text } = await run([signal]);
    expect(text).toContain("Early signals");
    expect(text).toContain("Unconfirmed");
    expect(text).toContain("Official blogs. 1 source so far.");
    expect(text.indexOf("A lab posts a small speech model")).toBeGreaterThan(
      text.indexOf("Source headline of u"),
    );
    expect(html).toContain('href="https://lab.example/speech"');
  });

  test("no block when there is none", async () => {
    const { text } = await run([]);
    expect(text).not.toContain("Early signals");
  });
});

describe("with radar's digest (ADR 0038)", () => {
  const now = Date.parse("2026-11-20T08:00:00Z");
  const resonance = {
    id: "s1",
    sourceHeadline: { lang: "en", text: "A lab posts a small speech model" },
    url: "https://lab.example/speech",
    groupName: "Official blogs",
    firstSeenAt: "2026-11-20T06:40:00Z",
    sourceCount: 2,
    echoCount: 2,
    score: 78,
    event: {
      state: "resonance" as const,
      early: 64.4,
      heat: 1,
      leadHours: null,
      toWaveHours: null,
      rising: false,
    },
  };
  const run = (carried: { ids: Set<string>; slugs: Set<string> } | null) =>
    morningEmail({
      ...BASE,
      queries: fake({
        "2026-11-20": edition("2026-11-20", 1, [row("top", 196), row("u", 120)], {
          early: [resonance],
        }),
      }),
      now,
      weeklyHref: "https://bd.test/w",
      carried,
    });

  test("lists only what the digest carried; the band is the resonance band", async () => {
    const mail = await run({ ids: new Set(["s1"]), slugs: new Set(["u"]) });
    expect(mail.text).toContain("Source headline of u");
    expect(mail.text).not.toContain("Source headline of top");
    expect(mail.text).toContain("Resonance");
    expect(mail.text).toContain("Official blogs. 2 sources. Early score 64.");
    expect(mail.text).not.toContain("Early signals");
    expect(mail.empty).toBe(false);
  });

  test("resonances only still make an edition; nothing carried makes none", async () => {
    expect((await run({ ids: new Set(["s1"]), slugs: new Set() })).empty).toBe(false);
    expect((await run({ ids: new Set(), slugs: new Set() })).empty).toBe(true);
  });
});
