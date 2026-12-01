/**
 * What the database query layer must do (#57), on any Database adapter:
 * the #162 contract checks over a written world (`world.ts`) and over an
 * empty database, and the rules the contracts' schemas cannot hold.
 * Framework-free: each check throws on failure. `queries.test.ts` runs them
 * on bun:sqlite; `scripts/cloudflare-smoke.ts` runs the same list on D1,
 * since Cloudflare tooling stays out of `bun test` (ADR 0018).
 */
import { deepStrictEqual as equal, ok } from "node:assert";
import type { ReadQueries, ShareCardKey, TopicPage } from "@bd/contracts";
import { slotStart } from "@bd/core";
import {
  corrections,
  correctionTexts,
  type Db,
  drizzleOver,
  echoes,
  events,
  runs,
  settingsHistory,
  topics,
  wavePoints,
} from "@bd/db";
import { readContractChecks } from "@bd/fixtures/contract";
import type { Database } from "@bd/ports";
import { and, eq } from "drizzle-orm";
import { createDatabaseReadQueries, type SiteFacts } from "../src/queries/index.ts";
import {
  at,
  BOARD,
  DAY,
  FAILED,
  FIRST,
  NOW,
  RUNNING,
  SITE,
  SKIPPED,
  tokyo,
  writeWorld,
} from "./world.ts";

export interface QueryCheck {
  name: string;
  run(): Promise<void>;
}

/** `open` must return a fresh database with every migration applied. */
export function queryChecks(open: () => Promise<Database>): QueryCheck[] {
  const layer = (db: Database, now = NOW, site: SiteFacts = SITE): ReadQueries =>
    createDatabaseReadQueries({ db, clock: { now: () => now }, site });
  // The checks only read, so the ones that change nothing share one world.
  let shared: Promise<Database> | undefined;
  const world = () => {
    shared ??= open().then(async (db) => {
      await writeWorld(db);
      return db;
    });
    return shared;
  };
  const read = async (now?: number, site?: SiteFacts) => layer(await world(), now, site);
  const topicOf = async (q: ReadQueries, slug: string): Promise<TopicPage> => {
    const found = await q.topic(slug);
    if (found?.kind !== "topic") throw new Error(`no topic ${slug}`);
    return found.topic;
  };

  /** A world of its own, changed by `edit`. */
  const changed = async (
    edit: (db: Db) => Promise<unknown>,
    settings?: Record<string, unknown>,
  ): Promise<ReadQueries> => {
    const db = await open();
    await writeWorld(db, settings === undefined ? {} : { settings });
    await edit(drizzleOver(db));
    return layer(db);
  };
  const merge = (db: Db, from: string, into: string) =>
    db
      .update(topics)
      .set({ mergedInto: into, mergedAt: at(19, 6, 1) })
      .where(eq(topics.id, from));

  const checks: QueryCheck[] = [];
  const check = (name: string, run: () => Promise<void>) => checks.push({ name, run });

  // ------------------------------------------------------------- contracts

  const langs = ["en", "zh", "ja"] as const;
  const shareCards: ShareCardKey[] = langs.flatMap((lang): ShareCardKey[] => [
    { kind: "topic", slug: "rise-slug", lang },
    { kind: "topic", slug: "gone-slug", lang },
    { kind: "topic", slug: "flat-slug", lang },
    { kind: "site", card: "front", lang },
    { kind: "site", card: "track_record", lang },
    { kind: "site", card: "about", lang },
  ]);
  const probes = {
    slots: [BOARD, FIRST, "20261118T1500", "20261119T0200"],
    days: ["2026-11-19", "2026-11-18", "2026-11-13"],
    slugs: ["rise", "today", "fall", "gone", "again", "draft", "flat", "back", "old", "older"].map(
      (id) => `${id}-slug`,
    ),
    groupIds: SITE.sources.map((s) => s.id),
    queries: ["chip", "école", "outlets", "title", "a"],
    shareCards,
  };
  // The names come from a layer that is never run; each check opens its own.
  const unread = layer({} as Database);
  for (const [i, { name }] of readContractChecks(unread, probes).entries()) {
    check(`contract: ${name}`, async () => {
      const found = readContractChecks(await read(), probes)[i];
      if (found === undefined) throw new Error(`no check ${name}`);
      const value = await found.run();
      // Equal after parsing: no field outside the contract.
      equal(found.schema.parse(value), value);
    });
  }
  const nothing = { slots: [], days: [], slugs: [], queries: ["chip"], shareCards: [] };
  const fresh = { ...nothing, days: ["2026-11-19"], groupIds: ["forum_a"] };
  const site = shareCards.filter((k) => k.kind === "site");
  const empty = { ...fresh, shareCards: site };
  for (const [i, { name }] of readContractChecks(unread, empty).entries()) {
    check(`contract, empty database: ${name}`, async () => {
      const found = readContractChecks(layer(await open()), empty)[i];
      if (found === undefined) throw new Error(`no check ${name}`);
      const value = await found.run();
      equal(found.schema.parse(value), value);
    });
  }

  // ------------------------------------------------------------- site meta

  check("siteMeta: the last finished run, the next slot and the settings", async () => {
    equal(await (await read()).siteMeta(), {
      siteName: "Breaker Delta",
      languages: ["en", "zh", "ja"],
      defaultLanguage: "en",
      timeZone: "Asia/Tokyo",
      lastRunAt: "2026-11-19T14:03:00+09:00",
      lastSlot: BOARD,
      nextRunAt: "2026-11-19T16:00:00+09:00",
      runIntervalMinutes: 60,
      reviewWindowDays: 14,
      tideMinWaves: 2,
      summariesEnabled: true,
      mail: { enabled: false },
      analytics: { googleAnalytics: false, umami: false, plausible: false },
    });
  });

  check("siteMeta: stored settings decide, and an empty database has the defaults", async () => {
    const db = await open();
    const before = await layer(db).siteMeta();
    equal([before.lastSlot, before.lastRunAt, before.summariesEnabled], [null, null, false]);
    await writeWorld(db, {
      settings: { runIntervalMinutes: 30, languages: ["ja"], timeZone: "UTC", tideMinWaves: 5 },
    });
    const meta = await layer(db).siteMeta();
    equal(meta.nextRunAt, "2026-11-19T06:30:00+00:00");
    equal([meta.languages, meta.defaultLanguage, meta.tideMinWaves], [["ja"], "ja", 5]);
    equal(meta.summariesEnabled, false);
    const faked = layer(db, NOW, { ...SITE, writerOutsideSettings: true });
    equal((await faked.siteMeta()).summariesEnabled, true);
  });

  // --------------------------------------------------------------- editions

  check("edition: every wave up at the latest finished run, by its stored rank", async () => {
    const e = await (await read()).edition();
    if (e === null) throw new Error("no edition");
    equal(
      e.ranking.map((r) => [r.rank, r.slug, r.height, r.sourceCount]),
      [
        [1, "rise-slug", 100, 3],
        [2, "today-slug", 80, 3],
        [3, "fall-slug", 60, 2],
        [4, "gone-slug", 50, 2],
        [5, "again-slug", 40, 2],
        [6, "draft-slug", 30, 2],
      ],
    );
    equal([e.slot, e.startsAt, e.label], [BOARD, "2026-11-19T14:00:00+09:00", "14:00"]);
    equal([e.waveCount, e.formedToday, e.seaState], [6, 2, "moderate"]);
    equal(
      e.tideTable.map((t) => [t.slug, t.formedAt, t.height]),
      [
        ["today-slug", "2026-11-19T11:00:00+09:00", 80],
        ["draft-slug", "2026-11-19T12:00:00+09:00", 30],
      ],
    );
    // The last four finished runs: the failed and the missing one are not among them.
    equal(e.ranking[0]?.trend, [94, 96, 98, 100]);
    equal(e.ranking[1]?.trend, [50, 60, 70, 80]);
    const then = await (await read()).edition({ slot: "20261119T0200" });
    equal(then?.ranking[0]?.trend, [84, 86, 88, 94]);
  });

  check("edition: the 24-hour change is measured from the point a day before", async () => {
    const e = await (await read()).edition();
    const change = Object.fromEntries(e?.ranking.map((r) => [r.slug, r.change24h]) ?? []);
    equal(change["rise-slug"], ((100 - 52) / 52) * 100);
    equal(change["fall-slug"], ((60 - 84) / 84) * 100);
    // Formed today: an echo or nothing a day before.
    equal([change["today-slug"], change["draft-slug"]], [null, null]);
    equal(
      e?.ebb.notices.map((n) => [n.slug, n.peak.height, n.peak.at, n.height]),
      [["fall-slug", 86, "2026-11-18T12:00:00+09:00", 60]],
    );
    equal(e?.ebb.wentFlat24h, 1);
  });

  check("edition: an earlier run shows its own ranking, names and day", async () => {
    const e = await (await read()).edition({ slot: "20261118T1400" });
    equal(e?.label, "23:00");
    equal(
      e?.ranking.map((r) => [r.slug, r.height]),
      [
        ["rise-slug", 70],
        ["fall-slug", 75],
        ["gone-slug", 50],
        ["again-slug", 40],
        ["flat-slug", 20],
      ].sort((a, b) => Number(b[1]) - Number(a[1])),
    );
    equal([e?.formedToday, e?.seaState], [0, "calm"]);
    const rise = e?.ranking.find((r) => r.slug === "rise-slug");
    equal(rise?.headlines[0]?.text, "First words title");
  });

  check("edition: only a finished run is one", async () => {
    const q = await read();
    for (const slot of [RUNNING, FAILED, SKIPPED, "20261201T0000", "nonsense", ""]) {
      equal(await q.edition({ slot }), null);
    }
  });

  check("edition: stubs due within the window, and verdicts confirmed in it", async () => {
    const e = await (await read()).edition();
    // Past due and unconfirmed is still due; p-rise and p-again are too far off.
    equal(
      e?.verdicts.due.map((d) => d.predictionId),
      ["p-gone", "p-fall"],
    );
    equal(
      e?.verdicts.recent.map((v) => [v.predictionId, v.outcome, v.revised, v.slug]),
      [
        ["p-flat", "partial", true, "flat-slug"],
        ["p-old", "hit", false, "old-slug"],
      ],
    );
    // As it was while 23:00 was the latest edition: the revision came later.
    const then = await (await read()).edition({ slot: "20261118T1400" });
    equal(
      then?.verdicts.recent.map((v) => [v.predictionId, v.outcome, v.revised]),
      [
        ["p-flat", "undetermined", false],
        ["p-old", "hit", false],
      ],
    );
  });

  check("edition: classifieds are the day's echoes with one source, newest first", async () => {
    const e = await (await read()).edition();
    equal(e?.classifieds.total, 3);
    equal(
      e?.classifieds.items.map((i) => [i.id, i.groupName]),
      [
        ["s2", "Unlisted Z"],
        ["s1", "Forum A"],
      ],
    );
  });

  check("editionList: every slot of the day, with three bars for a finished run", async () => {
    const list = await (await read()).editionList();
    if (list === null) throw new Error("no list");
    equal(list.day, "2026-11-19");
    equal(
      list.days.map((d) => [d.day, d.exists]),
      [
        ["2026-11-19", true],
        ["2026-11-18", true],
        ["2026-11-17", false],
        ["2026-11-16", false],
        ["2026-11-15", false],
        ["2026-11-14", false],
        ["2026-11-13", false],
      ],
    );
    equal(list.slots.length, 24);
    const of = (slot: string) => list.slots.find((s) => s.slot === slot);
    equal(of(BOARD)?.status, "printed");
    equal(of(BOARD)?.waveCount, 6);
    equal(of(BOARD)?.top, [
      { height: 100, formedToday: false },
      { height: 80, formedToday: true },
      { height: 60, formedToday: false },
    ]);
    // An unfinished run is an empty slot, whatever it wrote.
    for (const [slot, status] of [
      [RUNNING, "upcoming"],
      [FAILED, "missed"],
      [SKIPPED, "missed"],
      ["20261119T0700", "upcoming"],
    ] as const) {
      const { status: found, waveCount, top } = of(slot) ?? {};
      equal([slot, found, waveCount, top], [slot, status, 0, []]);
    }
  });

  check("editionList: from the site's first run on, for the last 7 days only", async () => {
    const q = await read();
    const list = await q.editionList({ day: "2026-11-18" });
    equal(list?.slots[0]?.slot, FIRST);
    equal(list?.slots.length, 12);
    ok(list?.slots.every((s) => s.status === "printed"));
    equal(await q.editionList({ day: "2026-11-12" }), null);
    equal(await q.editionList({ day: "2026-11-20" }), null);
    equal((await q.editionList({ day: "2026-11-13" }))?.slots, []);
  });

  check("editionList: the interval setting, not 60 minutes, makes the slots", async () => {
    const db = await open();
    await writeWorld(db, { settings: { runIntervalMinutes: 45, timeZone: "UTC" } });
    const list = await layer(db).editionList();
    const grid = list?.slots.filter((s) => s.status !== "printed") ?? [];
    ok(grid.some((s) => s.slot === "20261119T0645" && s.label === "06:45"));
    const start = (slot: string) => slotStart(slot) / 60_000;
    equal(list?.slots.filter((s) => start(s.slot) % 45 === 0).length, (24 * 60) / 45);
    // Runs that finished at another interval keep their slot.
    ok(list?.slots.some((s) => s.slot === BOARD && s.status === "printed"));
    const slots = list?.slots.map((s) => s.slot) ?? [];
    equal(slots, [...slots].sort());
  });

  check("editionList: a fresh site has no edition and its slots are to come", async () => {
    const list = await layer(await open()).editionList();
    equal(list?.days.map((d) => d.exists).includes(true), false);
    ok((list?.slots.length ?? 0) > 0 && list?.slots.every((s) => s.status === "upcoming"));
  });

  check("edition and editionList count the same waves: none without an echo", async () => {
    // What the compute step writes for a wave whose echoes all moved away.
    const q = await changed((db) =>
      db
        .update(wavePoints)
        .set({ sourceCount: 0, echoCount: 0 })
        .where(and(eq(wavePoints.slot, BOARD), eq(wavePoints.topicId, "fall"))),
    );
    const e = await q.edition();
    const slot = (await q.editionList())?.slots.find((s) => s.slot === BOARD);
    equal([e?.waveCount, e?.ranking.length, slot?.waveCount], [5, 5, 5]);
    equal(
      e?.ranking.map((r) => r.slug),
      ["rise-slug", "today-slug", "gone-slug", "again-slug", "draft-slug"],
    );
    equal(
      slot?.top.map((t) => t.height),
      e?.ranking.slice(0, 3).map((r) => r.height),
    );
  });

  check("classifieds: a wave's echo is never one, nor is a later run's echo counted", async () => {
    // After a split, every echo of a wave that is up comes from one group.
    const split = await changed((db) =>
      db.update(echoes).set({ groupId: "labs_c" }).where(eq(echoes.id, "d2")),
    );
    equal((await split.edition())?.classifieds.total, 3);
    // The running run found its second source: at the board it had one.
    const limits = { ...SITE.limits, classifieds: 10 };
    const db = await open();
    await writeWorld(db);
    const write = drizzleOver(db);
    await write.update(echoes).set({ topicId: "pair" }).where(eq(echoes.id, "n2"));
    await write.update(echoes).set({ topicId: null }).where(eq(echoes.id, "p2"));
    const e = await layer(db, NOW, { ...SITE, limits }).edition();
    ok(e?.classifieds.items.some((i) => i.id === "p1"));
  });

  check("editionList: the current slot's failed run is missed, not to come", async () => {
    const q = await changed((db) =>
      db.update(runs).set({ status: "failed" }).where(eq(runs.slot, RUNNING)),
    );
    const list = await q.editionList();
    equal(list?.slots.find((s) => s.slot === RUNNING)?.status, "missed");
  });

  check("editionList: a changed interval leaves the slots before it as they were", async () => {
    const zone = { timeZone: "Asia/Tokyo" };
    const history = (minutes: number, changedAt: number) => (db: Db) =>
      db
        .insert(settingsHistory)
        .values({ json: JSON.stringify({ ...zone, runIntervalMinutes: minutes }), changedAt });
    // Hourly until 15:05, every 15 minutes since.
    const shorter = await (
      await changed(
        async (db) => {
          await db.delete(settingsHistory);
          await history(60, at(18, 2))(db);
          await history(15, at(19, 6, 5))(db);
        },
        { ...zone, runIntervalMinutes: 15 },
      )
    ).editionList();
    equal(
      shorter?.slots.filter((s) => s.status === "missed").map((s) => s.slot),
      [SKIPPED, FAILED],
    );
    equal(
      shorter?.slots
        .filter((s) => s.slot >= BOARD)
        .slice(0, 4)
        .map((s) => [s.slot, s.status]),
      [
        [BOARD, "printed"],
        [RUNNING, "upcoming"],
        ["20261119T0615", "upcoming"],
        ["20261119T0630", "upcoming"],
      ],
    );
    equal(shorter?.slots.length, 15 + 9 * 4);
    // Every 15 minutes until 14:20, hourly since: 14:15 did not run, and is not to come.
    const longer = await (
      await changed(
        async (db) => {
          await db.delete(settingsHistory);
          await history(15, at(18, 2))(db);
          await history(60, at(19, 5, 20))(db);
        },
        { ...zone, runIntervalMinutes: 60 },
      )
    ).editionList();
    equal(
      longer?.slots
        .filter((s) => s.slot >= BOARD)
        .slice(0, 4)
        .map((s) => [s.slot, s.status]),
      [
        [BOARD, "printed"],
        ["20261119T0515", "missed"],
        [RUNNING, "upcoming"],
        ["20261119T0700", "upcoming"],
      ],
    );
  });

  check("editionList: a past slot of a shorter interval is missed, not to come", async () => {
    const zone = { timeZone: "Asia/Tokyo" };
    const db = await open();
    await writeWorld(db, { settings: { ...zone, runIntervalMinutes: 60 } });
    const write = drizzleOver(db);
    await write.delete(settingsHistory);
    for (const [runIntervalMinutes, changedAt] of [
      [15, at(18, 2)],
      [60, at(19, 6, 35)],
    ] as const) {
      const json = JSON.stringify({ ...zone, runIntervalMinutes });
      await write.insert(settingsHistory).values({ json, changedAt });
    }
    // 15:40: the current hour's slot is 15:00, and 15:15 and 15:30 are over.
    const list = await layer(db, at(19, 6, 40)).editionList();
    equal(
      list?.slots
        .filter((s) => s.slot >= RUNNING)
        .slice(0, 4)
        .map((s) => [s.slot, s.status]),
      [
        [RUNNING, "upcoming"],
        ["20261119T0615", "missed"],
        ["20261119T0630", "missed"],
        ["20261119T0700", "upcoming"],
      ],
    );
  });

  // ---------------------------------------------------------------- changes

  check("changes: newest run first, and a run still going adds only the desk's", async () => {
    const { runs, nextBefore } = await (await read()).changes();
    equal(
      runs.map((r) => [r.slot, r.changes.map((c) => `${c.type} ${c.topic.slug}`)]),
      [
        [RUNNING, ["withdrawn gone-slug", "verdict flat-slug"]],
        ["20261119T0400", ["went_flat flat-slug"]],
        ["20261119T0200", ["summary_updated rise-slug", "wave_rising rise-slug"]],
        [FAILED, ["summary_updated again-slug"]],
        ["20261118T1100", ["withdrawn again-slug"]],
        ["20261118T1000", ["corrected again-slug"]],
        ["20261118T0900", ["corrected rise-slug"]],
        ["20261118T0500", ["wave_formed rise-slug"]],
        ["20261118T0400", ["went_flat back-slug"]],
        // Its topic was merged: the survivor stands for it.
        ["20261118T0300", ["wave_formed rise-slug"]],
      ],
    );
    equal(nextBefore, null);
    equal([runs[1]?.label, runs[1]?.startsAt], ["13:00", "2026-11-19T13:00:00+09:00"]);
  });

  check("changes: the line of detail is code's or the desk's", async () => {
    const { runs } = await (await read()).changes();
    const line = (slot: string, i = 0) =>
      runs.find((r) => r.slot === slot)?.changes[i]?.detail.map((d) => `${d.lang}: ${d.text}`);
    equal(line("20261119T0200", 1), [
      "en: Up from 60 to 94 in 24 hours.",
      "zh: 24 小时内从 60 升到 94。",
      "ja: 24 時間で 60 から 94 に上昇。",
    ]);
    equal(line("20261119T0200", 0)?.[0], "en: Version 2.");
    equal(line("20261118T0500")?.[0], "en: Independent sources: 3.");
    equal(line("20261118T0900"), ["en: It was two, not three."]);
    equal(line(RUNNING, 0), ["en: It named the wrong maker."]);
    equal(line(RUNNING, 1)?.[0], "en: Our call was partly right.");
    // No text stored: code's own words.
    equal(line("20261118T1100")?.[0], "en: We withdrew the summary.");
  });

  check("changes: filtered by type, paged by run and by the feedLimit setting", async () => {
    const q = await read();
    const flat = await q.changes({ types: ["went_flat"] });
    equal(
      flat.runs.map((r) => r.slot),
      ["20261119T0400", "20261118T0400"],
    );
    equal((await q.changes({ types: [] })).runs, []);
    equal((await q.changes({ types: ["verdict"] })).runs.length, 1);

    const db = await open();
    await writeWorld(db, { settings: { feedLimit: 3, timeZone: "Asia/Tokyo" } });
    const pages: string[][] = [];
    let before: string | null = null;
    do {
      const page: Awaited<ReturnType<ReadQueries["changes"]>> = await layer(db).changes(
        before === null ? {} : { before },
      );
      pages.push(page.runs.map((r) => r.slot));
      before = page.nextBefore;
    } while (before !== null);
    equal(pages, [
      [RUNNING, "20261119T0400"],
      ["20261119T0200", FAILED],
      ["20261118T1100", "20261118T1000", "20261118T0900"],
      ["20261118T0500", "20261118T0400", "20261118T0300"],
    ]);
  });

  check("changes: a run with more changes than feedLimit is still one whole page", async () => {
    const db = await open();
    await writeWorld(db, { settings: { feedLimit: 1, timeZone: "Asia/Tokyo" } });
    const page = await layer(db).changes();
    equal(
      page.runs.map((r) => [r.slot, r.changes.length]),
      [[RUNNING, 2]],
    );
    equal(page.nextBefore, RUNNING);
  });

  // ----------------------------------------------------------------- topics

  check("topic: the page of a wave that is up", async () => {
    const t = await topicOf(await read(), "rise-slug");
    equal([t.state, t.height, t.rank, t.sourceCount], ["up", 100, 1, 3]);
    equal(t.sourceHeadline, { lang: "en", text: "An older story" });
    equal(t.headlines, [
      { lang: "en", text: "Second words title" },
      { lang: "ja", text: "Second words 題" },
    ]);
    equal(t.shortTitles, []);
    equal(t.summary, {
      status: "published",
      version: 2,
      publishedAt: "2026-11-19T11:03:00+09:00",
      labels: ["unverified", "source_text_not_read"],
      texts: [
        { lang: "en", title: "Second words title", body: "Second words body, about a chip" },
        { lang: "ja", title: "Second words 題", body: "Second words 本文" },
      ],
      evidenceEchoIds: ["r1", "r3"],
      writer: "writer-b",
      reason: [
        { lang: "en", text: "Written again after new echoes." },
        { lang: "zh", text: "有新的回波后重写。" },
        { lang: "ja", text: "新しいエコーの後に更新。" },
      ],
    });
    equal(
      t.earlierVersions.map((v) => [v.version, v.corrections]),
      [[1, 1]],
    );
    equal(
      t.corrections.map((c) => [c.id, c.version, c.texts]),
      [["fix-rise", 1, [{ lang: "en", text: "It was two, not three." }]]],
    );
    equal(
      t.related.map((r) => r.slug),
      ["today-slug", "fall-slug", "gone-slug"],
    );
    equal([t.prediction?.id, t.prediction?.verdicts], ["p-rise", []]);
  });

  check(
    "topic: clippings are the stored echoes, oldest first, with where they came from",
    async () => {
      const t = await topicOf(await read(), "rise-slug");
      equal(
        t.clippings.map((c) => [c.id, c.role, c.mergedFrom, c.url]),
        [
          ["o1", "origin", "old-slug", "https://press-b.example/o1"],
          ["o2", "pickup", "older-slug", "https://forum-a.example/o2"],
          ["r1", "pickup", null, "https://forum-a.example/r1"],
          ["r2", "origin", null, "https://press-b.example/r2"],
          ["r3", "pickup", null, "https://labs-c.example/r3"],
        ],
      );
      equal(t.clippings[0]?.wave, { slug: "rise-slug", shortTitles: [], height: 100 });
      equal(
        t.mergedFrom.map((m) => [m.slug, m.echoCount, m.sourceHeadline.text, m.mergedAt]),
        [
          ["old-slug", 1, "An older story", tokyo(at(14, 1))],
          ["older-slug", 2, "An older story", tokyo(at(15, 1))],
        ],
      );
    },
  );

  check("topic: the history is one point per run, with what happened", async () => {
    const t = await topicOf(await read(), "rise-slug");
    equal([t.history.points[0]?.slot, t.history.points.at(-1)?.slot], [FIRST, BOARD]);
    equal(t.history.points.at(-1)?.height, 100);
    equal(
      t.history.annotations.map((a) => [a.kind, a.at]),
      [
        ["formed", tokyo(at(12, 9))],
        ["merged", tokyo(at(14, 1))],
        ["merged", tokyo(at(15, 1))],
        ["summary", tokyo(at(18, 5, 3))],
        ["correction", tokyo(at(18, 9))],
        ["summary", tokyo(at(19, 2, 3))],
      ],
    );
    // Before it formed it was an echo: that point is not the wave's.
    const today = await topicOf(await read(), "today-slug");
    equal(today.history.points[0]?.slot, "20261119T0200");
  });

  check("topic: a flat wave has no rank and says when it went flat", async () => {
    const t = await topicOf(await read(), "flat-slug");
    equal([t.state, t.rank, t.height, t.change24h], ["flat", null, 6, null]);
    equal(t.wentFlatAt, "2026-11-19T13:00:00+09:00");
    equal(t.peak, { height: 20, at: "2026-11-18T12:00:00+09:00" });
    ok(t.history.annotations.some((a) => a.kind === "went_flat"));
    ok(t.history.annotations.some((a) => a.kind === "peak"));
    equal(t.clippings[0]?.wave, null);
    equal(
      t.prediction?.verdicts.map((v) => [v.id, v.outcome, v.revises]),
      [
        ["v-flat-1", "undetermined", null],
        ["v-flat-2", "partial", "v-flat-1"],
      ],
    );
  });

  check("topic: what the running run wrote is not there yet", async () => {
    const q = await read();
    equal(await q.topic("next-slug"), null);
    const back = await topicOf(q, "back-slug");
    equal([back.state, back.height, back.wentFlatAt], ["flat", 4, tokyo(at(18, 4))]);
    equal(
      back.clippings.map((c) => c.id),
      ["b1", "b2"],
    );
    const rise = await topicOf(q, "rise-slug");
    equal(rise.summary.status === "published" && rise.summary.version, 2);
    const all = JSON.stringify([
      await q.edition(),
      await q.changes(),
      await q.echoes(),
      await q.trackRecord(),
      await q.sources(),
      await q.source("forum_a"),
      await q.search("running"),
      rise,
      back,
    ]);
    for (const leak of ["running run", "next-slug", "Is back", "p-next"]) {
      ok(!all.includes(leak), `${leak} is shown before its run finished`);
    }
  });

  check("topic: a merged slug forwards to the end of its merges", async () => {
    const q = await read();
    equal(await q.topic("old-slug"), { kind: "redirect", to: "rise-slug" });
    equal(await q.topic("older-slug"), { kind: "redirect", to: "rise-slug" });
    for (const slug of ["pair-slug", "no-such", ""]) equal(await q.topic(slug), null);
  });

  check("topic: a wave with no summary says why", async () => {
    const q = await read();
    const next = "2026-11-19T16:00:00+09:00";
    const today = await topicOf(q, "today-slug");
    equal(today.summary, { status: "none", reason: "pending", expectedAt: next });
    equal([today.headlines, today.prediction], [[], null]);
    const draft = await topicOf(q, "draft-slug");
    equal(draft.summary, { status: "none", reason: "failed_checks", expectedAt: next });

    const db = await open();
    await writeWorld(db, { settings: { timeZone: "Asia/Tokyo" } });
    const none = await topicOf(layer(db), "today-slug");
    equal(none.summary, { status: "none", reason: "no_writer", expectedAt: null });
  });

  check("a withdrawn summary's words are nowhere", async () => {
    const q = await read();
    const gone = await topicOf(q, "gone-slug");
    equal(gone.summary, {
      status: "withdrawn",
      withdrawnAt: "2026-11-19T15:05:00+09:00",
      reason: [{ lang: "en", text: "It named the wrong maker." }],
    });
    equal([gone.headlines, gone.shortTitles], [[], []]);
    equal(
      gone.earlierVersions.map((v) => v.version),
      [1],
    );
    // The review registration stays (ADR 0006).
    equal(gone.prediction?.id, "p-gone");
    const card = await q.shareCard({ kind: "topic", slug: "gone-slug", lang: "en" });
    equal(card?.card === "topic" && card.headline.text, "A recall");
    equal((await q.search("withdrawn words")).counts, { waves: 0, echoes: 0, sources: 0 });

    const all = JSON.stringify([
      await q.edition(),
      await q.edition({ slot: "20261118T1400" }),
      await q.changes(),
      await q.echoes(),
      await q.trackRecord(),
      await q.source("labs_c"),
      await q.search("a"),
      gone,
      await topicOf(q, "rise-slug"),
      await topicOf(q, "again-slug"),
    ]);
    // "Wrong words" was withdrawn and replaced: the correction that quotes it goes too.
    for (const leak of ["Withdrawn words", "Wrong words"]) {
      ok(!all.includes(leak), `${leak} is shown`);
    }
  });

  check("a withdrawn version that was replaced leaves its history, not its words", async () => {
    const t = await topicOf(await read(), "again-slug");
    equal(t.summary.status === "published" && [t.summary.version, t.summary.texts[0]?.title], [
      2,
      "Right words title",
    ]);
    equal(t.headlines[0]?.text, "Right words title");
    equal(t.corrections, []);
    equal(
      t.earlierVersions.map((v) => [v.version, v.corrections]),
      [[1, 0]],
    );
    equal(
      t.history.annotations.map((a) => a.kind),
      ["formed", "peak", "summary", "withdrawn", "summary"],
    );
  });

  check("a summary whose cited echoes have all moved away is not shown", async () => {
    const db = await open();
    await writeWorld(db);
    await drizzleOver(db).update(echoes).set({ topicId: "pair" }).where(eq(echoes.topicId, "flat"));
    const t = await topicOf(layer(db), "flat-slug");
    equal(t.summary, { status: "none", reason: "failed_checks", expectedAt: null });
    equal(t.clippings, []);
    // Its test stays on the record, named by an echo its summary cited.
    equal(t.sourceHeadline.text, "Quiet now");
    const record = await layer(db).trackRecord();
    ok(record.ledger.some((row) => row.slug === "flat-slug"));
  });

  check("a withheld summary's words are nowhere: title, body, search or correction", async () => {
    const withCorrection = async (db: Db) => {
      const id = "fix-flat";
      await db
        .insert(corrections)
        .values({ id, summaryId: "flat-1", kind: "correction", editor: "ed", at: at(18, 12) });
      await db
        .insert(correctionTexts)
        .values({ correctionId: id, lang: "en", text: "Quiet words was wrong." });
      await db.insert(events).values({
        type: "corrected",
        topicId: "flat",
        slot: "20261118T1200",
        at: at(18, 12),
        correctionId: id,
      });
    };
    const everywhere = async (q: ReadQueries) =>
      JSON.stringify([
        await topicOf(q, "flat-slug"),
        await q.edition(),
        await q.edition({ slot: "20261118T1400" }),
        await q.changes(),
        await q.trackRecord(),
        await q.search("quiet words"),
        await q.source("labs_c"),
        await q.shareCard({ kind: "topic", slug: "flat-slug", lang: "en" }),
      ]);
    // With its echoes in place all of it is shown: the check can see a leak.
    const before = await changed(withCorrection);
    equal((await before.search("quiet words")).counts.waves, 1);
    for (const words of ["Quiet words title", "Quiet words body", "Quiet words was wrong"]) {
      ok((await everywhere(before)).includes(words), `${words} is not shown before`);
    }
    equal((await topicOf(before, "flat-slug")).corrections.length, 1);

    const after = await changed(async (db) => {
      await withCorrection(db);
      await db.update(echoes).set({ topicId: "pair" }).where(eq(echoes.topicId, "flat"));
    });
    ok(!(await everywhere(after)).includes("Quiet words"));
    const t = await topicOf(after, "flat-slug");
    equal([t.headlines, t.corrections], [[], []]);
    equal(
      t.earlierVersions.map((v) => [v.version, v.corrections]),
      [[1, 0]],
    );
    for (const query of ["quiet words body", "quiet words title", "本文", "題"]) {
      ok(!(await after.search(query)).waves.some((w) => w.slug === "flat-slug"));
    }
    const { runs: feed } = await after.changes({ types: ["corrected"] });
    const line = feed.find((r) => r.slot === "20261118T1200")?.changes[0]?.detail[0]?.text;
    equal(line, "The summary was corrected.");

    // One cited echo left is enough; the others are no longer cited.
    const half = await changed((db) =>
      db.update(echoes).set({ topicId: "pair" }).where(eq(echoes.id, "l1")),
    );
    const kept = await topicOf(half, "flat-slug");
    equal(kept.summary.status === "published" && kept.summary.evidenceEchoIds, ["l2"]);
    equal(kept.headlines[0]?.text, "Quiet words title");
    equal((await half.search("quiet words body")).counts.waves, 1);
  });

  check("a merged topic's own words stay: its echoes went with the merge", async () => {
    const record = await (await read()).trackRecord();
    equal(record.ledger[0]?.headlines[0]?.text, "Merged words title");
  });

  check("topic: related leaves out a topic merged since the run", async () => {
    const q = await changed((db) => merge(db, "rise", "today"));
    equal(await q.topic("rise-slug"), { kind: "redirect", to: "today-slug" });
    for (const slug of ["today-slug", "draft-slug"]) {
      const t = await topicOf(q, slug);
      ok(!t.related.some((r) => r.slug === "rise-slug"), `${slug} lists rise-slug`);
    }
    equal(
      (await topicOf(q, "today-slug")).related.map((r) => r.slug),
      ["fall-slug", "gone-slug", "again-slug"],
    );
    // The edition is the run's own record: it still has both.
    equal((await q.edition())?.ranking[0]?.slug, "rise-slug");
  });

  check("a merge that loops names no page, and does not hang", async () => {
    const q = await changed(async (db) => {
      await merge(db, "fall", "gone");
      await merge(db, "gone", "fall");
    });
    for (const slug of ["fall-slug", "gone-slug"]) {
      const found = await q.topic(slug);
      ok(found === null || found.kind === "redirect");
    }
  });

  check("topic: a summary in none of the site's languages keeps the ones it has", async () => {
    const db = await open();
    await writeWorld(db, { settings: { languages: ["zh"], timeZone: "Asia/Tokyo" } });
    const t = await topicOf(layer(db), "rise-slug");
    equal(t.summary.status === "published" && t.summary.texts.map((x) => x.lang), ["en", "ja"]);
    equal(t.headlines, []);
  });

  // ----------------------------------------------------------------- echoes

  check("echoes: today's, in a wave or not, newest first", async () => {
    const all = await (await read()).echoes();
    equal(all.day, "2026-11-19");
    equal([all.total, all.single.total, all.inWave.total], [11, 5, 6]);
    equal(
      all.single.items.map((i) => i.id),
      ["s2", "s1", "p2", "p1", "s4"],
    );
    equal(
      all.inWave.items.map((i) => [i.id, i.wave?.slug]),
      [
        ["d2", "draft-slug"],
        ["d1", "draft-slug"],
        ["t3", "today-slug"],
        ["t2", "today-slug"],
        ["r3", "rise-slug"],
        ["t1", "today-slug"],
      ],
    );
    ok(all.single.items.every((i) => i.wave === null));
    equal(all.single.items[1]?.title, { lang: "und", text: "A chip on its own" });
    equal(all.single.items[1]?.firstSeenAt, "2026-11-19T13:10:00+09:00");
  });

  check("echoes: a limit cuts the lists, not the totals", async () => {
    const two = await (await read()).echoes({ limit: 2 });
    equal([two.total, two.single.total, two.inWave.total], [11, 5, 6]);
    equal(
      [two.single.items, two.inWave.items].map((l) => l.map((i) => i.id)),
      [
        ["s2", "s1"],
        ["d2", "d1"],
      ],
    );
    equal((await (await read()).echoes({ limit: 0 })).single, { total: 5, items: [] });
  });

  // ------------------------------------------------------------ track record

  check("trackRecord: scored by each test's last confirmed verdict", async () => {
    const r = await (await read()).trackRecord();
    equal(r.score, { rate: 0.75, confirmed: 2, hit: 1, partial: 1, miss: 0, undetermined: 0 });
    equal(r.registered, 6);
    equal(
      r.marks.map((m) => [m.predictionId, m.mark, m.revised, m.slug]),
      [
        ["p-old", "hit", false, "old-slug"],
        ["p-gone", "under_review", false, "gone-slug"],
        ["p-flat", "partial", true, "flat-slug"],
        ["p-fall", "under_review", false, "fall-slug"],
        ["p-rise", "waiting", false, "rise-slug"],
        ["p-again", "waiting", false, "again-slug"],
      ],
    );
    equal(
      r.ledger.map((row) => row.prediction.id),
      r.marks.map((m) => m.predictionId),
    );
    // A merged topic keeps its test, under its own slug and its echo's title.
    equal(r.ledger[0]?.sourceHeadline.text, "An older story");
    equal(
      r.overdue.map((row) => row.prediction.id),
      ["p-gone"],
    );
    equal(r.byWriter, [
      { writer: "writer-a", summaries: 7, rate: 0.75 },
      { writer: "writer-b", summaries: 1, rate: null },
    ]);
    equal(r.firstDueAt, null);
  });

  check(
    "trackRecord: before any verdict, the first due date; undetermined is in no rate",
    async () => {
      const early = await (await read(at(15, 0))).trackRecord();
      equal([early.score.confirmed, early.score.rate], [0, null]);
      equal(early.firstDueAt, tokyo(at(15, 0)));
      const undecided = await (await read(at(18, 13))).trackRecord();
      equal(undecided.score, {
        rate: 1,
        confirmed: 2,
        hit: 1,
        partial: 0,
        miss: 0,
        undetermined: 1,
      });
    },
  );

  check("trackRecord: overdue counts from the due date plus the grace days", async () => {
    const ids = async (now: number, grace: number) => {
      const limits = { ...SITE.limits, overdueGraceDays: grace };
      const r = await (await read(now, { ...SITE, limits })).trackRecord();
      return r.overdue.map((row) => row.prediction.id);
    };
    const due = at(15, 1);
    equal(await ids(due + 3 * DAY, 3), []);
    equal(await ids(due + 3 * DAY + 1, 3), ["p-gone"]);
    equal(await ids(due + 1, 0), ["p-old", "p-gone"]);
  });

  // ---------------------------------------------------------------- sources

  check("sources: each group's state is read from its stored scans", async () => {
    const list = await (await read()).sources();
    equal([list.lastSlot, list.reporting], [BOARD, 1]);
    equal(
      list.groups.map((g) => [g.id, g.status.state, g.status.since, g.status.lastScanAt]),
      [
        // The failed scan of the running run does not count yet.
        ["forum_a", "reporting", tokyo(at(19, 3)), tokyo(at(19, 5))],
        ["press_b", "late", tokyo(at(19, 5)), tokyo(at(19, 4))],
        ["labs_c", "failing", tokyo(at(19, 4)), tokyo(at(19, 3))],
        ["papers_d", "off", tokyo(at(19, 5)), tokyo(at(19, 5))],
        ["never_e", "not_scanned", tokyo(at(18, 2)), null],
      ],
    );
    const forum = list.groups[0];
    equal([forum?.echoesToday, forum?.echoes14d], [4, 7]);
    equal([forum?.role, forum?.category, forum?.members], ["first_hand", "forum", 2]);
  });

  check("sources: with no source list there is none, and no group is made up", async () => {
    const q = await read(NOW, { ...SITE, sources: [] });
    equal(await q.sources(), { lastSlot: BOARD, reporting: 0, groups: [] });
    equal(await q.source("forum_a"), null);
    const [first] = (await q.echoes({ limit: 2 })).single.items.slice(1);
    equal([first?.groupId, first?.groupName], ["forum_a", "forum_a"]);
  });

  check("source: its last scans, today's echoes and its place in this week's waves", async () => {
    const q = await read();
    const labs = await q.source("labs_c");
    equal(labs?.scans, [
      { slot: "20261119T0300", result: "reported" },
      { slot: "20261119T0400", result: "missed" },
      { slot: BOARD, result: "missed" },
    ]);
    equal(labs?.memberNames, ["Lab"]);
    equal(
      labs?.recentEchoes.map((e) => e.id),
      ["d1", "t3", "r3"],
    );
    equal(
      labs?.waves.map((w) => [w.slug, w.position, w.joinedAt]),
      [
        ["draft-slug", 1, tokyo(at(19, 2, 50))],
        ["today-slug", 3, tokyo(at(19, 2, 2))],
        ["rise-slug", 3, tokyo(at(19, 1, 30))],
        ["gone-slug", 1, tokyo(at(16, 3))],
        ["again-slug", 1, tokyo(at(15, 3))],
        ["fall-slug", 1, tokyo(at(14, 1))],
      ],
    );
    // Its echo of rise is more than a week old; pair is not a wave.
    equal(
      (await q.source("forum_a"))?.waves.map((w) => [w.slug, w.position]),
      [["today-slug", 2]],
    );
    equal(await q.source("unlisted_z"), null);
  });

  // ----------------------------------------------------------------- search

  check("search: waves by height, flat ones after, with every matched range", async () => {
    const r = await (await read()).search(" Chip ");
    equal(r.query, " Chip ");
    equal(
      r.waves.map((w) => [w.slug, w.state]),
      [
        ["rise-slug", "up"],
        ["today-slug", "up"],
        ["fall-slug", "up"],
        ["again-slug", "up"],
        ["flat-slug", "flat"],
      ],
    );
    const body = "Second words body, about a chip";
    const start = body.indexOf("chip");
    equal(r.waves[0]?.matches, [{ field: "summary", lang: "en", start, end: start + 4 }]);
    // No headline of its own: found by its source's title.
    equal(r.waves[1]?.matches, [{ field: "headline", lang: "en", start: 14, end: 18 }]);
    equal([r.waves[0]?.dueAt, r.waves[1]?.dueAt], [tokyo(at(26, 9)), null]);
    equal([r.waves[0]?.peakHeight, r.waves[4]?.peakHeight], [100, 20]);
    equal(r.waves[4]?.wentFlatAt, tokyo(at(19, 4)));
    // The last 14 days, newest first; not the running run's, not three weeks ago.
    equal(
      r.echoes.map((e) => [e.id, e.matches]),
      [
        ["s1", [{ field: "title", lang: "und", start: 2, end: 6 }]],
        ["t1", [{ field: "title", lang: "en", start: 14, end: 18 }]],
        ["r1", [{ field: "title", lang: "en", start: 0, end: 4 }]],
      ],
    );
    equal(
      r.sources.map((s) => [s.id, s.matches]),
      [["forum_a", [{ field: "description", lang: "en", start: 14, end: 18 }]]],
    );
    equal(r.counts, { waves: 5, echoes: 3, sources: 1 });
  });

  check("search: folds case outside ASCII too, and reads the query as text", async () => {
    const q = await read();
    equal(
      (await q.search("école")).echoes.map((e) => e.id),
      ["t2", "t1"],
    );
    equal((await q.search("本文")).counts.waves, 4);
    equal((await q.search("press b")).sources[0]?.matches, [
      { field: "name", lang: "und", start: 0, end: 7 },
    ]);
    for (const query of ["", "  ", "%", "_", "'", "\\", "a%c", "x".repeat(400)]) {
      const r = await q.search(query);
      equal([query, r.waves, r.echoes, r.sources], [query, [], [], []]);
    }
  });

  check("search and shareCard: a merged topic is not found", async () => {
    const q = await changed(async (db) => {
      await merge(db, "fall", "rise");
      await merge(db, "today", "rise");
    });
    // By its summary's words, and by its source's title.
    ok(!(await q.search("fading words")).waves.some((w) => w.slug === "fall-slug"));
    ok(!(await q.search("école")).waves.some((w) => w.slug === "today-slug"));
    equal(await q.shareCard({ kind: "topic", slug: "fall-slug", lang: "en" }), null);
    const before = await read();
    equal((await before.search("fading words")).waves[0]?.slug, "fall-slug");
    equal((await before.search("école")).waves[0]?.slug, "today-slug");
  });

  check("search: a long list is cut at feedLimit, its count is not", async () => {
    const db = await open();
    await writeWorld(db, { settings: { feedLimit: 2, timeZone: "Asia/Tokyo" } });
    const r = await layer(db).search("chip");
    equal([r.echoes.length, r.counts.echoes], [2, 3]);
  });

  // ------------------------------------------------------------ share cards

  check("shareCard: the topic's, the front's and the record's own numbers", async () => {
    const q = await read();
    const edition = { slot: BOARD, label: "14:00", day: "2026-11-19" };
    equal(await q.shareCard({ kind: "topic", slug: "rise-slug", lang: "ja" }), {
      card: "topic",
      lang: "ja",
      edition,
      slug: "rise-slug",
      rank: 1,
      state: "up",
      headline: { lang: "ja", text: "Second words 題" },
      height: 100,
      sourceCount: 3,
      echoCount: 3,
    });
    // No Chinese headline: the source's own.
    const zh = await q.shareCard({ kind: "topic", slug: "rise-slug", lang: "zh" });
    equal(zh?.card === "topic" && zh.headline, { lang: "en", text: "An older story" });
    const front = await q.shareCard({ kind: "site", card: "front", lang: "en" });
    equal(front, {
      card: "front",
      lang: "en",
      edition,
      waveCount: 6,
      formedToday: 2,
      top: [
        { headline: { lang: "en", text: "Second words title" }, height: 100 },
        { headline: { lang: "en", text: "ÉCOLE opens a CHIP lab" }, height: 80 },
        { headline: { lang: "en", text: "Fading words title" }, height: 60 },
      ],
    });
    const record = await q.shareCard({ kind: "site", card: "track_record", lang: "en" });
    equal(record?.card === "track_record" && [record.marks, record.score.rate], [
      ["hit", "partial"],
      0.75,
    ]);
    for (const slug of ["old-slug", "next-slug", "pair-slug", "no-such"]) {
      equal(await q.shareCard({ kind: "topic", slug, lang: "en" }), null);
    }
  });

  check("shareCard: none in a language the site does not have", async () => {
    const db = await open();
    await writeWorld(db, { settings: { languages: ["en"], timeZone: "Asia/Tokyo" } });
    equal(await layer(db).shareCard({ kind: "site", card: "about", lang: "ja" }), null);
    const rise = await topicOf(layer(db), "rise-slug");
    equal(rise.headlines, [{ lang: "en", text: "Second words title" }]);
    equal(rise.summary.status === "published" && rise.summary.texts.length, 1);
  });

  return checks;
}
