import { describe, expect, test } from "bun:test";
import type { Language } from "@bd/contracts";
import {
  type EditionList,
  EditionSlotSchema,
  LANGUAGE_TAGS,
  type ReadQueries,
} from "@bd/contracts";
import { createFixtureReadQueries } from "@bd/fixtures";
import { prefixOf } from "../core/languages.ts";
import { lastRuns } from "../core/pages/newsstand.tsx";
import { createSite } from "../core/site.ts";

// The newsstand on the front page (#116), from fixtures and from lists of
// other run intervals.

const busy = createFixtureReadQueries("busy");
const LATEST = "20261119T0500";
const OLDER = "20261119T0200";

const visit = (q: ReadQueries, path: string) =>
  createSite(() => q).fetch(new Request(`http://x${path}`));
/**
 * A page's HTML. With no path, or only a query, the page is the latest
 * edition's own (`/edition/<slot>`), which ends with the newsstand; the
 * latest front page and the tide page have none (2026-12).
 */
const html = async (q: ReadQueries, path = "") => {
  if (path !== "" && !path.startsWith("?")) return (await visit(q, path)).text();
  const { lastSlot } = await q.siteMeta();
  return (await visit(q, `/edition/${lastSlot}${path}`)).text();
};

const text = (s: string) => s.replaceAll("&quot;", '"').replaceAll("&amp;", "&");

/** What one page's newsstand says, oldest paper first, as it stands. */
function stand(page: string) {
  const at = page.indexOf('<section class="Newsstand"');
  // The stand alone: the Back issues drawer after it has papers too.
  const part = at === -1 ? "" : page.slice(at, page.indexOf('<div class="Newsstand-issues">', at));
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

describe("the newsstand closes an edition's page (front page redesign, 2026-12)", () => {
  test("it is the last thing in the page's content, where the box's link lands, with the latest edition on its sign", async () => {
    const page = await html(busy);
    expect(page).toContain('<section class="Newsstand" id="newsstand" aria-label="Newsstand">');
    const main = page.slice(page.indexOf("<main"), page.indexOf("</main>"));
    expect(main.lastIndexOf('<section class="Band"')).toBeLessThan(
      main.indexOf('<section class="Newsstand"'),
    );
    // The box is on the front page, and its link lands here.
    const front = await html(busy, "/");
    expect(front).not.toContain('<section class="Newsstand"');
    expect(front).toContain(
      `<a class="NewsBox-earlier" href="/edition/${LATEST}#newsstand">Earlier editions</a>`,
    );
    expect(await html(busy, "/tide")).not.toContain('<section class="Newsstand"');
    expect(main).toContain('<a class="NewsBox-earlier" href="#newsstand">Earlier editions</a>');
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
    const zh = stand(await html(busy, `/zh-hans/edition/${LATEST}`));
    expect(zh.sign).toBe("14:00 版");
    expect(zh.papers.at(-1)).toMatchObject({
      href: `/zh-hans/edition/${LATEST}`,
      label: "打开 14:00 版，16 浪",
      up: "16 浪",
    });
    expect(zh.next).toMatchObject({ time: "15:00", inMinutes: "{minutes}分后" });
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
    expect(page).toContain('<strong class="Masthead-edition-tag">11:00 edition</strong>');
    expect(page).toContain("The 11:00 edition. Sea state:");
    const older = stand(page);
    expect(older.sign).toBe("The 11:00 edition");
    expect(older.papers.filter((p) => p.current).map((p) => p.time)).toEqual(["11:00"]);
    expect(older.back).toEqual(["/", "Back to the latest edition"]);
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
    // The latest front page lists the first ten (`indexShown`); an older edition's lists them all.
    expect(index(await html(busy, "/"))).toEqual(now.slice(0, 10));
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

/** `q` with `edition` giving each slot its own time, in UTC, as `every`'s sites have. */
function timed(q: ReadQueries): ReadQueries {
  return {
    ...q,
    async edition(opts) {
      const e = await q.edition(opts);
      if (e === null) return null;
      const iso = `${e.slot.slice(0, 4)}-${e.slot.slice(4, 6)}-${e.slot.slice(6, 8)}T${e.slot.slice(9, 11)}:${e.slot.slice(11, 13)}:00Z`;
      return { ...e, startsAt: iso, label: iso.slice(11, 16) };
    },
  };
}

/** What a page's Earlier pile and Back issues drawer say. */
function drawer(page: string) {
  const at = page.indexOf('<details class="BackIssues"');
  const part = at === -1 ? "" : page.slice(at, page.indexOf("</details>", at));
  const places = [...part.matchAll(/<li class="BackIssues-place">(.*?)<\/li>/g)].map(
    ([, p = ""]) => {
      if (p.startsWith('<a class="EditionPaper"')) {
        return {
          kind: "printed",
          href: /href="([^"]+)"/.exec(p)?.[1],
          time: /EditionPaper-time">([^<]+)</.exec(p)?.[1],
          current: p.includes("aria-current"),
        };
      }
      const [, kind, time, text] =
        /^<span class="BackIssues-(\w+)"><span class="BackIssues-time">([^<]+)<\/span> <span class="BackIssues-text">([^<]+)</.exec(
          p,
        ) ?? [];
      return { kind, time, text };
    },
  );
  return {
    here: at !== -1,
    open: part.startsWith('<details class="BackIssues" open'),
    pile: {
      text: [...part.matchAll(/class="BackIssues-(?:earlier|held)">([^<]+)</g)].map((m) => m[1]),
      current: part.includes('<summary class="BackIssues-pile" aria-current="true">'),
    },
    days: [
      ...part.matchAll(/<a class="Filters-item" href="([^"]+)"( aria-current="page")?>([^<]+)</g),
    ].map(([, href, current, label]) => ({ href, label, current: current !== undefined })),
    list: /<ol class="BackIssues-list" aria-label="([^"]+)"/.exec(part)?.[1],
    places,
  };
}

describe("the Back issues drawer (issue 117)", () => {
  test("closed on the front page, on the day of the edition shown, its days the list's", async () => {
    const d = drawer(await html(busy));
    expect([d.here, d.open]).toEqual([true, false]);
    expect(d.pile).toEqual({ text: ["Earlier", "7 days"], current: false });
    expect(d.list).toBe("The editions of Nov 19");
    const list = await busy.editionList();
    expect(d.days.map((x) => x.label)).toEqual([
      "Today",
      "Wed 18",
      "Tue 17",
      "Mon 16",
      "Sun 15",
      "Sat 14",
      "Fri 13",
    ]);
    expect(d.days.map((x) => x.href)).toEqual(
      (list?.days ?? []).map((x) => `/edition/${LATEST}?day=${x.day}#back-issues`),
    );
    expect(d.days.filter((x) => x.current).map((x) => x.label)).toEqual(["Today"]);
  });

  test("one place per slot of the day: printed a paper, missed empty, upcoming not yet", async () => {
    const list = await busy.editionList();
    const { places } = drawer(await html(busy));
    expect(places.map((p) => p.time)).toEqual((list?.slots ?? []).map((s) => s.label));
    const kinds = { printed: "printed", missed: "missed", upcoming: "later" } as const;
    expect(places.map((p) => p.kind)).toEqual((list?.slots ?? []).map((s) => kinds[s.status]));
    expect(places.find((p) => p.time === "03:00")).toEqual({
      kind: "missed",
      time: "03:00",
      text: "not printed",
    });
    expect(places.find((p) => p.time === "15:00")).toEqual({
      kind: "later",
      time: "15:00",
      text: "not yet",
    });
    expect(places.filter((p) => p.kind === "printed" && "current" in p && p.current)).toEqual([
      { kind: "printed", href: `/edition/${LATEST}`, time: "14:00", current: true },
    ]);
  });

  test("every status a slot can have is drawn: only a printed one is a paper", async () => {
    const list = await busy.editionList();
    if (list === null) throw new Error("busy has a list");
    const statuses = EditionSlotSchema.shape.status.options;
    const slot = list.slots[0];
    if (slot === undefined) throw new Error("busy has a slot");
    const slots = statuses.map((status, i) => ({
      ...slot,
      slot: `20261119T0${i}00`,
      label: `0${i}:00`,
      status,
    }));
    const page = await html({ ...busy, editionList: async () => ({ ...list, slots }) });
    const want = { printed: "printed", missed: "missed", upcoming: "later" };
    expect(Object.keys(want).sort()).toEqual([...statuses].sort());
    expect(drawer(page).places.map((p) => p.kind)).toEqual(statuses.map((s) => want[s]));
  });

  test("a day in the URL opens the drawer on it; one not offered or with no list does not", async () => {
    const open = drawer(await html(busy, "?day=2026-11-19"));
    expect([open.open, open.list]).toEqual([true, "The editions of Nov 19"]);
    for (const day of ["2026-11-18", "2026-11-01", "nope", ""]) {
      const d = drawer(await html(busy, `?day=${day}`));
      expect([day, d.open, d.list]).toEqual([day, false, "The editions of Nov 19"]);
    }
  });

  test("on an edition's page the days link to that page, in its language", async () => {
    const d = drawer(await html(busy, `/ja/edition/${OLDER}`));
    expect(d.days[0]).toEqual({
      href: `/ja/edition/${OLDER}?day=2026-11-19#back-issues`,
      label: "今日",
      current: true,
    });
    expect(d.days[1]?.label).toBe("18日（水）");
    expect(d.pile.text).toEqual(["以前", "7日分"]);
  });

  test("any interval: a place per run of the day", async () => {
    for (const [interval, count, last, places] of [
      [30, 40, "2026-11-19T22:30:00Z", 40],
      [180, 30, "2026-11-19T06:00:00Z", 3],
      [1440, 30, "2026-11-19T00:00:00Z", 1],
    ] as const) {
      const d = drawer(await html(await every(interval, count, last)));
      expect([interval, d.places.length]).toEqual([interval, places]);
      expect(d.places.every((p) => p.kind === "printed")).toBe(true);
    }
  });

  test("an older day by its URL, every 3 hours: its 8 runs", async () => {
    const q = await every(180, 30, "2026-11-19T06:00:00Z");
    const d = drawer(await html(q, "?day=2026-11-18"));
    expect([d.open, d.list, d.places.map((p) => p.time).join(" ")]).toEqual([
      true,
      "The editions of Nov 18",
      "00:00 03:00 06:00 09:00 12:00 15:00 18:00 21:00",
    ]);
  });

  test("the days offered are the list's (editionDays), and a day with no edition has none", async () => {
    const { queries } = lists(60, 30, "2026-11-19T06:00:00Z");
    const three = {
      async editionList(opts?: { day?: string }) {
        const list = await queries.editionList(opts);
        if (list === null) return null;
        const days = list.days.slice(0, 3).map((d, i) => ({ ...d, exists: i !== 1 }));
        return days.some((d) => d.day === list.day) ? { ...list, days } : null;
      },
    };
    const meta = await busy.siteMeta();
    const q: ReadQueries = {
      ...busy,
      ...three,
      siteMeta: async () => ({ ...meta, timeZone: "UTC", lastSlot: "20261119T0600" }),
      edition: async (opts) => {
        const e = await busy.edition();
        if (e === null) throw new Error("busy has an edition");
        return { ...e, slot: opts?.slot ?? "20261119T0600", startsAt: "2026-11-19T06:00:00Z" };
      },
    };
    const d = drawer(await html(q));
    // The pile counts the days the row offers, not the days the setting names.
    expect(d.pile.text).toEqual(["Earlier", "2 days"]);
    expect(d.days.map((x) => x.label)).toEqual(["Today", "Tue 17"]);
    expect(drawer(await html(q, "?day=2026-11-18")).open).toBe(false);
    expect(drawer(await html(q, "?day=2026-11-17")).open).toBe(true);
  });

  test("a young site, one day with an edition: the pile says one day, as its row has", async () => {
    const d = drawer(await html(await every(60, 3, "2026-11-19T06:00:00Z")));
    expect(d.days.map((x) => x.label)).toEqual(["Today"]);
    expect(d.pile.text).toEqual(["Earlier", "1 day"]);
  });

  test("an edition not on the stand: the pile is selected, with its time, on its day", async () => {
    const q = timed(await every(60, 40, "2026-11-19T06:00:00Z"));
    const first = "20261117T1500";
    const d = drawer(await html(q, `/edition/${first}`));
    expect(d.pile).toEqual({ text: ["Earlier", "15:00"], current: true });
    expect([d.open, d.list]).toEqual([false, "The editions of Nov 17"]);
    expect(d.places.filter((p) => "current" in p && p.current).map((p) => p.time)).toEqual([
      "15:00",
    ]);
  });

  test("it reads no list the stand has read: on / one per day, on an older day's page one more", async () => {
    const { queries, asked } = lists(60, 60, "2026-11-19T06:00:00Z");
    const meta = await busy.siteMeta();
    const q: ReadQueries = {
      ...timed(await every(60, 60, "2026-11-19T06:00:00Z")),
      ...queries,
      siteMeta: async () => ({ ...meta, timeZone: "UTC", lastSlot: "20261119T0600" }),
    };
    await html(q);
    expect(asked).toEqual(["2026-11-19", "2026-11-18"]);
    asked.length = 0;
    await html(q, "/edition/20261117T0600");
    expect(asked).toEqual(["2026-11-19", "2026-11-18", "2026-11-17"]);
  });
});
