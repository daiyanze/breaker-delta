import { describe, expect, test } from "bun:test";
import type { Language } from "@bd/contracts";
import { type EditionList, LANGUAGE_TAGS, type ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { prefixOf } from "../core/languages.ts";
import { lastRuns } from "../core/pages/newsstand.tsx";
import { createSite } from "../core/site.ts";

// An edition's own page and the runs the pages offer as papers. The
// newsstand and its Back issues drawer are on no page for now (owner,
// 2026-12-19): the box's rack and the mosaic's tile name the newest runs.

const busy = createFixtureReadQueries("busy");
const LATEST = "20261119T0500";
const OLDER = "20261119T0200";

const visit = (q: ReadQueries, path: string) =>
  createSite(() => q).fetch(new Request(`http://x${path}`));
const html = async (q: ReadQueries, path: string) => (await visit(q, path)).text();

/** The papers in the newspaper box's rack of an edition's page, newest first. */
const rack = (page: string) =>
  [...page.matchAll(/<li class="NewsBox-paper"><a class="EditionPaper"([\s\S]*?)<\/a>/g)].map(
    ([, a = ""]) => ({
      href: /href="([^"]+)"/.exec(a)?.[1],
      label: /aria-label="([^"]+)"/.exec(a)?.[1],
      time: /EditionPaper-time">([^<]+)</.exec(a)?.[1],
    }),
  );

describe("the newsstand is on no page (owner, 2026-12-19)", () => {
  test("not on the latest front page, an edition's page or the tide page, nor with a day in the URL", async () => {
    for (const path of [
      "/",
      `/edition/${LATEST}`,
      `/edition/${OLDER}`,
      `/edition/${OLDER}?day=2026-11-18`,
      "/tide",
      "/zh-hans/",
      `/ja/edition/${OLDER}`,
    ]) {
      const page = await html(busy, path);
      expect({ path, stand: page.includes('class="Newsstand') }).toEqual({ path, stand: false });
      expect({ path, drawer: page.includes("BackIssues") }).toEqual({ path, drawer: false });
      expect({ path, anchor: page.includes("#newsstand") }).toEqual({ path, anchor: false });
    }
  });
});

describe("an edition has its own URL", () => {
  test("/edition/<slot> is the front page of that run, with the way back", async () => {
    const res = await visit(busy, `/edition/${OLDER}`);
    expect(res.status).toBe(200);
    const page = await res.text();
    expect(page).toContain("<title>The 11:00 edition, Nov 19 · Breaker Delta</title>");
    expect(page).toContain('<strong class="Masthead-edition-tag">11:00 edition</strong>');
    expect(page).toContain("The 11:00 edition. Sea state:");
    expect(page).toContain('<a class="NewsBox-back" href="/">Back to the latest edition</a>');
    // The whole page is that edition's: its waves, not the latest ones.
    const then = (await busy.edition({ slot: OLDER }))?.ranking.map((r) => r.slug) ?? [];
    const now = (await busy.edition())?.ranking.map((r) => r.slug) ?? [];
    // Not the spare rows (`indexFillRows`), which show only where the column has room.
    const index = (p: string) =>
      [
        ...p
          .replace(/<li class="Index-item" data-spare>[\s\S]*?<\/li>/g, "")
          .matchAll(/<a class="IndexRow" href="\/topic\/([^"]+)"/g),
      ].map((m) => m[1]);
    expect(index(page)).toEqual(then);
    // The latest edition's own page lists its own.
    expect(index(await html(busy, `/edition/${LATEST}`))).toEqual(now);
    expect(then).not.toEqual(now);
  });

  test("the way back is not on the latest edition's own page", async () => {
    expect(await html(busy, `/edition/${LATEST}`)).not.toContain("NewsBox-back");
  });

  test("the rack's papers each open their own edition", async () => {
    const papers = rack(await html(busy, `/edition/${LATEST}`));
    expect(papers.length).toBe(3);
    expect(new Set(papers.map((p) => p.href)).size).toBe(3);
    for (const { href } of papers) expect(href).toMatch(/^\/edition\/\d{8}T\d{4}$/);
    expect(papers.map((p) => p.href)).not.toContain(`/edition/${LATEST}`);
  });

  test("the same page in the other languages, for search engines and the menu", async () => {
    const page = await html(busy, `/edition/${OLDER}`);
    for (const lang of ["zh", "ja"]) {
      expect(page).toContain(
        `hreflang="${LANGUAGE_TAGS[lang as Language]}" href="http://x/${prefixOf(lang as Language)}/edition/${OLDER}"`,
      );
    }
    expect(page).toContain(`hreflang="x-default" href="http://x/edition/${OLDER}"`);
  });

  test("a slot with no edition is not found", async () => {
    for (const slot of ["20261119T0000", "nope", "__proto__"]) {
      const res = await visit(busy, `/edition/${slot}`);
      expect({ slot, status: res.status }).toEqual({ slot, status: 404 });
    }
    expect((await visit(createFixtureReadQueries("fresh"), `/edition/${LATEST}`)).status).toBe(404);
  });
});

const MINUTE = 60_000;
const slotOf = (ms: number) => new Date(ms).toISOString().slice(0, 16).replaceAll(/[-:]/g, "");

/**
 * The edition lists of a site that has run every `interval` minutes, in UTC,
 * `count` times up to `last`.
 */
function lists(interval: number, count: number, last: string) {
  const end = Date.parse(last);
  const runs = Array.from({ length: count }, (_, i) => end - (count - 1 - i) * interval * MINUTE);
  const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const today = dayOf(end);
  const days = Array.from({ length: 7 }, (_, i) => dayOf(Date.parse(today) - i * 24 * 60 * MINUTE));
  const list = (day: string): EditionList => ({
    day,
    days: days.map((d) => ({ day: d, exists: runs.some((r) => dayOf(r) === d) })),
    slots: [
      ...runs
        .filter((r) => dayOf(r) === day)
        .map((r, i) => ({
          slot: slotOf(r),
          startsAt: new Date(r).toISOString(),
          label: new Date(r).toISOString().slice(11, 16),
          status: "printed" as const,
          waveCount: i + 1,
          top: [{ height: 100, formedToday: false }],
        })),
    ],
  });
  const asked: string[] = [];
  const queries = {
    async editionList(opts?: { day?: string }) {
      const day = opts?.day ?? today;
      asked.push(day);
      return days.includes(day) ? list(day) : null;
    },
  };
  return { runs: runs.map(slotOf), queries, asked };
}

/** The busy site with another interval's runs. */
async function every(interval: number, count: number, last: string): Promise<ReadQueries> {
  const { queries, runs } = lists(interval, count, last);
  const meta = await busy.siteMeta();
  const edition = await busy.edition();
  if (edition === null) throw new Error("busy has an edition");
  const lastSlot = runs.at(-1) ?? null;
  return {
    ...busy,
    ...queries,
    siteMeta: async () => ({
      ...meta,
      timeZone: "UTC",
      lastSlot,
      runIntervalMinutes: interval,
      nextRunAt: new Date(Date.parse(last) + interval * MINUTE).toISOString(),
    }),
    edition: async (opts) => ({ ...edition, slot: opts?.slot ?? lastSlot ?? "" }),
  };
}

describe("papers are runs, not clock hours", () => {
  test("every 30 minutes: the last 12 runs, six hours", async () => {
    const { runs, queries, asked } = lists(30, 40, "2026-11-19T22:30:00Z");
    expect((await lastRuns(queries, 12)).map((r) => r.slot)).toEqual(runs.slice(-12));
    expect(asked).toEqual(["2026-11-19"]);
    const site = await every(30, 40, "2026-11-19T22:30:00Z");
    const papers = rack(await html(site, `/edition/${runs.at(-1)}`));
    expect(papers.map((p) => p.time).join(" ")).toBe("22:00 21:30 21:00");
  });

  test("every 3 hours: the last 12 runs, over three days, an earlier day named", async () => {
    const { runs, queries, asked } = lists(180, 30, "2026-11-19T06:00:00Z");
    expect((await lastRuns(queries, 12)).map((r) => r.slot)).toEqual(runs.slice(-12));
    // The days it takes, no more.
    expect(asked).toEqual(["2026-11-19", "2026-11-18", "2026-11-17"]);
    // On the page of the first run of a day, the rack names the day before.
    const site = await every(180, 30, "2026-11-19T06:00:00Z");
    const papers = rack(await html(site, `/edition/${runs.at(-1)}`));
    expect(papers.map((p) => p.time).join(" ")).toBe("03:00 00:00 21:00");
    expect(papers[0]?.label).toBe("Open the 03:00 edition, 2 up");
    expect(papers[2]?.label).toBe("Open the 21:00 edition of Nov 18, 8 up");
  });

  test("once a day: one paper a day, as many as the days offered", async () => {
    const { runs, queries } = lists(1440, 30, "2026-11-19T00:00:00Z");
    expect((await lastRuns(queries, 12)).map((r) => r.slot)).toEqual(runs.slice(-7));
  });

  test("a young site: the runs there are; a day with none is not asked for", async () => {
    const { runs, queries, asked } = lists(60, 3, "2026-11-19T06:00:00Z");
    expect((await lastRuns(queries, 12)).map((r) => r.slot)).toEqual(runs);
    expect(asked).toEqual(["2026-11-19"]);
    expect(await lastRuns({ editionList: async () => null }, 12)).toEqual([]);
  });
});

/** `q` with `edition` giving each slot its own time, in UTC, as `every`'s sites have. */
