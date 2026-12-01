import { describe, expect, test } from "bun:test";
import type { EditionList, ReadQueries } from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { lastRuns } from "../core/pages/newsstand.tsx";
import { createSite } from "../core/site.ts";

// The newsstand on the front page (#116), from fixtures and from lists of
// other run intervals.

const busy = createFixtureReadQueries("busy");
const LATEST = "20261119T0500";
const OLDER = "20261119T0200";

const visit = (q: ReadQueries, path: string) =>
  createSite(() => q).fetch(new Request(`http://x${path}`));
const html = async (q: ReadQueries, path = "/") => (await visit(q, path)).text();

const text = (s: string) => s.replaceAll("&quot;", '"').replaceAll("&amp;", "&");

/** What one page's newsstand says, oldest paper first, as it stands. */
function stand(page: string) {
  const at = page.indexOf('<section class="Newsstand"');
  const part = at === -1 ? "" : page.slice(at, page.indexOf("</section>", at));
  const papers = [...part.matchAll(/<a class="EditionPaper"([\s\S]*?)<\/a>/g)]
    .map(([, a = ""]) => ({
      href: /href="([^"]+)"/.exec(a)?.[1],
      label: /aria-label="([^"]+)"/.exec(a)?.[1],
      current: a.includes("aria-current"),
      time: /EditionPaper-time">([^<]+)</.exec(a)?.[1],
      bars: [...a.matchAll(/<rect width="([\d.]+)%"/g)].map((m) => Number(m[1])),
      formed: a.includes("data-formed"),
      up: /EditionPaper-up">([^<]+)</.exec(a)?.[1],
    }))
    .reverse();
  const island = /<bd-island name="NextEdition" props="([^"]+)"/.exec(part)?.[1];
  return {
    here: at !== -1,
    sign: /<h2 class="Newsstand-sign">([^<]+)</.exec(part)?.[1],
    back: /<a class="Newsstand-back" href="([^"]+)"><span class="Newsstand-long">([^<]+)</
      .exec(part)
      ?.slice(1),
    papers,
    next: island === undefined ? undefined : (JSON.parse(text(island)) as Record<string, string>),
  };
}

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

describe("the newsstand is the first thing on the front page", () => {
  test("it opens the page's content, with the latest edition on its sign", async () => {
    const page = await html(busy);
    expect(page).toContain('<main class="page"><section class="Newsstand" aria-label="Newsstand">');
    expect(stand(page).sign).toBe("The 14:00 edition");
  });

  test("the last 12 runs, newest last; the one that was missed has no paper", async () => {
    const { papers } = stand(await html(busy));
    expect(papers.map((p) => p.time).join(" ")).toBe(
      "02:00 04:00 05:00 06:00 07:00 08:00 09:00 10:00 11:00 12:00 13:00 14:00",
    );
    expect(papers.map((p) => p.current).indexOf(true)).toBe(11);
  });

  test("a paper's three bars are that edition's three tallest waves", async () => {
    const list = await busy.editionList();
    const { papers } = stand(await html(busy));
    for (const p of papers) {
      const slot = list?.slots.find((s) => p.href === `/edition/${s.slot}`);
      expect(p.bars).toEqual((slot?.top ?? []).map((w) => w.height / 2));
      expect(p.bars).toHaveLength(3);
      expect(p.formed).toBe(slot?.top[0]?.formedToday === true);
      expect(p.up).toBe(`${slot?.waveCount} up`);
    }
    // And the ranking's of the page each opens, where the set has that edition.
    for (const slot of [LATEST, OLDER]) {
      const ranking = (await busy.edition({ slot }))?.ranking ?? [];
      const paper = papers.find((p) => p.href === `/edition/${slot}`);
      expect(paper?.bars).toEqual(ranking.slice(0, 3).map((r) => r.height / 2));
    }
  });

  test("the tallest wave formed that day: its bar is red", async () => {
    const list = await busy.editionList();
    if (list === null) throw new Error("busy has a list");
    const slots = list.slots.map((s) => ({
      ...s,
      top: s.top.map((w, i) => ({ ...w, formedToday: s.slot === OLDER ? i === 0 : i === 1 })),
    }));
    const page = await html({ ...busy, editionList: async () => ({ ...list, slots }) });
    expect(
      stand(page)
        .papers.filter((p) => p.formed)
        .map((p) => p.time),
    ).toEqual(["11:00"]);
  });

  test("in each language", async () => {
    const zh = stand(await html(busy, "/zh/"));
    expect(zh.sign).toBe("14:00 版");
    expect(zh.papers.at(-1)).toMatchObject({
      href: `/zh/edition/${LATEST}`,
      label: "打开 14:00 版，16 浪",
      up: "16 浪",
    });
    expect(zh.next).toMatchObject({ time: "15:00", inMinutes: "{minutes} 分钟后" });
    const ja = stand(await html(busy, `/ja/edition/${OLDER}`));
    expect(ja.sign).toBe("11:00 版");
    expect(ja.back).toEqual(["/ja/", "最新の版に戻る"]);
    expect(ja.papers[0]?.href).toStartWith("/ja/edition/");
  });

  test("no newsstand before the first run, nor when no edition is offered", async () => {
    expect(stand(await html(createFixtureReadQueries("fresh"))).here).toBe(false);
    expect(stand(await html({ ...busy, edition: async () => null })).here).toBe(false);
  });
});

describe("an edition has its own URL", () => {
  test("/edition/<slot> is the front page of that run, with the way back", async () => {
    const res = await visit(busy, `/edition/${OLDER}`);
    expect(res.status).toBe(200);
    const page = await res.text();
    expect(page).toContain("<title>The 11:00 edition, Nov 19 · Breaker Delta</title>");
    expect(page).toContain("scanned 11:00");
    expect(page).toContain("The 11:00 edition. Sea state:");
    const older = stand(page);
    expect(older.sign).toBe("The 11:00 edition");
    expect(older.papers.filter((p) => p.current).map((p) => p.time)).toEqual(["11:00"]);
    expect(older.back).toEqual(["/", "Back to the latest edition"]);
    // The whole page is that edition's: its waves, not the latest ones.
    const then = (await busy.edition({ slot: OLDER }))?.ranking.map((r) => r.slug) ?? [];
    const now = (await busy.edition())?.ranking.map((r) => r.slug) ?? [];
    const index = (p: string) =>
      [...p.matchAll(/<a class="IndexRow" href="\/topic\/([^"]+)"/g)].map((m) => m[1]);
    expect(index(page)).toEqual(then);
    expect(index(await html(busy))).toEqual(now);
    expect(then).not.toEqual(now);
  });

  test("the way back is on no page of the latest edition", async () => {
    expect(stand(await html(busy)).back).toBeUndefined();
    expect(stand(await html(busy, `/edition/${LATEST}`)).back).toBeUndefined();
  });

  test("every paper opens its own, the newest too", async () => {
    const hrefs = stand(await html(busy)).papers.map((p) => p.href);
    expect(new Set(hrefs).size).toBe(12);
    for (const href of hrefs) expect(href).toMatch(/^\/edition\/\d{8}T\d{4}$/);
  });

  test("the same page in the other languages, for search engines and the menu", async () => {
    const page = await html(busy, `/edition/${OLDER}`);
    for (const lang of ["zh", "ja"]) {
      expect(page).toContain(`hreflang="${lang}" href="http://x/${lang}/edition/${OLDER}"`);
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

describe("papers are runs, not clock hours", () => {
  test("every 30 minutes: the last 12 runs, six hours", async () => {
    const { runs, queries, asked } = lists(30, 40, "2026-11-19T22:30:00Z");
    expect((await lastRuns(queries, 12)).map((r) => r.slot)).toEqual(runs.slice(-12));
    expect(asked).toEqual(["2026-11-19"]);
    const { papers, next } = stand(await html(await every(30, 40, "2026-11-19T22:30:00Z")));
    expect(papers.map((p) => p.time).join(" ")).toBe(
      "17:00 17:30 18:00 18:30 19:00 19:30 20:00 20:30 21:00 21:30 22:00 22:30",
    );
    expect(next).toMatchObject({ at: "2026-11-19T23:00:00.000Z", time: "23:00" });
  });

  test("every 3 hours: the last 12 runs, over three days, an earlier day named", async () => {
    const { runs, queries, asked } = lists(180, 30, "2026-11-19T06:00:00Z");
    expect((await lastRuns(queries, 12)).map((r) => r.slot)).toEqual(runs.slice(-12));
    // The days it takes, no more.
    expect(asked).toEqual(["2026-11-19", "2026-11-18", "2026-11-17"]);
    const { papers, next } = stand(await html(await every(180, 30, "2026-11-19T06:00:00Z")));
    expect(papers.map((p) => p.time).join(" ")).toBe(
      "21:00 00:00 03:00 06:00 09:00 12:00 15:00 18:00 21:00 00:00 03:00 06:00",
    );
    expect(new Set(papers.map((p) => p.href)).size).toBe(12);
    expect(papers[0]?.label).toBe("Open the 21:00 edition of Nov 17, 8 up");
    expect(papers[8]?.label).toBe("Open the 21:00 edition of Nov 18, 8 up");
    expect(papers[11]?.label).toBe("Open the 06:00 edition, 3 up");
    expect(next).toMatchObject({ at: "2026-11-19T09:00:00.000Z", time: "09:00" });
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
