/**
 * What the database query layer must do (#57), on any Database adapter:
 * the #162 contract checks over a written world (`world.ts`) and over an
 * empty database, and the rules the contracts' schemas cannot hold.
 * Framework-free: each check throws on failure. `queries.test.ts` runs them
 * on bun:sqlite; `scripts/cloudflare-smoke.ts` runs the same list on D1,
 * since Cloudflare tooling stays out of `bun test` (ADR 0018).
 */
import { deepStrictEqual as equal, ok } from "node:assert";
import {
  EDITION_DAYS_MAX,
  type ReadQueries,
  type ShareCardKey,
  SourceDetailSchema,
  SourceListSchema,
  type TopicPage,
} from "@bd/contracts";
import { slotId, slotStart } from "@bd/core";
import {
  corrections,
  correctionTexts,
  type Db,
  drizzleOver,
  echoes,
  events,
  runSteps,
  runs,
  settingsHistory,
  settings as settingsTable,
  sourceFacts,
  sourceGroups,
  sourceMembers,
  sourceTexts,
  topicEdits,
  topics,
  wavePoints,
} from "@bd/db";
import { readContractChecks } from "@bd/fixtures/contract";
import type { Database } from "@bd/ports";
import { and, eq } from "drizzle-orm";
import { createDatabaseReadQueries } from "../../../packages/queries/src/index.ts";
import {
  at,
  BOARD,
  DAY,
  DISPLAY,
  FAILED,
  FIRST,
  NOW,
  RUNNING,
  SKIPPED,
  SOURCE_IDS,
  tokyo,
  WORLD_SETTINGS,
  writeRuns,
  writeWorld,
} from "./world.ts";

export interface QueryCheck {
  name: string;
  run(): Promise<void>;
}

/** `open` must return a fresh database with every migration applied. */
export function queryChecks(open: () => Promise<Database>): QueryCheck[] {
  const layer = (db: Database, now = NOW, writerOutsideSettings = false): ReadQueries =>
    createDatabaseReadQueries({ db, clock: { now: () => now }, writerOutsideSettings });
  // The checks only read, so the ones that change nothing share one world.
  let shared: Promise<Database> | undefined;
  const world = () => {
    shared ??= open().then(async (db) => {
      await writeWorld(db);
      return db;
    });
    return shared;
  };
  const read = async (now?: number) => layer(await world(), now);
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
    editionDays: 7,
    slots: [BOARD, FIRST, "20261118T1500", "20261119T0200"],
    days: ["2026-11-19", "2026-11-18", "2026-11-13"],
    slugs: ["rise", "today", "fall", "gone", "again", "draft", "flat", "back", "old", "older"].map(
      (id) => `${id}-slug`,
    ),
    groupIds: SOURCE_IDS,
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
  const nothing = {
    editionDays: 7,
    slots: [],
    days: [],
    slugs: [],
    queries: ["chip"],
    shareCards: [],
  };
  // An empty database has no source: `source(id)` is null for every id.
  const fresh = { ...nothing, days: ["2026-11-19"], groupIds: [] };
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
      unsubscribedDeleteDays: 30,
      pendingDeleteHours: 48,
      privacyChangedAt: null,
      mailBouncesToStop: 3,
      tideMinWaves: 2,
      indexShown: 10,
      indexFillRows: 30,
      ebbShown: 6,
      latestChangesShown: 5,
      newsImages: false,
      siteCacheSeconds: 60,
      siteSharedCacheSeconds: 3600,
      apiRateLimit: 60,
      summariesEnabled: true,
      mail: { enabled: false },
      sisterBeats: [],
      beatsDirectory: "",
      docsUrl: "",
      sourceRepository: "https://github.com/daiyanze/breaker-delta",
      privacyEmail: "",
      correctionsEmail: "",
      canonicalOrigin: "",
      analytics: { googleAnalytics: null, umami: null, plausible: null },
      counterScripts: {
        umami: "https://cloud.umami.is/script.js",
        plausible: "https://plausible.io/js/script.js",
      },
    });
  });

  // A sister beat (#491), as the desk stores one.
  const SISTER = {
    origin: "https://sea.example.org",
    name: [{ lang: "en" as const, text: "The sea" }],
    line: [{ lang: "en" as const, text: "Tides and ships." }],
  };
  check("siteMeta: stored settings decide, and an empty database has the defaults", async () => {
    const db = await open();
    const before = await layer(db).siteMeta();
    // The defaults ship with summarize chains (ADR 0023).
    equal([before.lastSlot, before.lastRunAt, before.summariesEnabled], [null, null, true]);
    await writeWorld(db, {
      settings: {
        runIntervalMinutes: 30,
        languages: ["ja"],
        timeZone: "UTC",
        tideMinWaves: 5,
        summarizeProviders: [],
        sisterBeats: [SISTER],
        beatsDirectory: "https://example.org/beats",
      },
    });
    const meta = await layer(db).siteMeta();
    equal([meta.sisterBeats, meta.beatsDirectory], [[SISTER], "https://example.org/beats"]);
    equal(meta.nextRunAt, "2026-11-19T06:30:00+00:00");
    equal([meta.languages, meta.defaultLanguage, meta.tideMinWaves], [["ja"], "ja", 5]);
    equal(meta.summariesEnabled, false);
    const faked = layer(db, NOW, true);
    equal((await faked.siteMeta()).summariesEnabled, true);
  });

  check(
    "siteMeta and topic: whether summaries are written follows the last summarize step (#90)",
    async () => {
      const db = await open();
      const chain = [{ name: "a", baseUrl: "https://a.test/v1", model: "m", apiKeyRef: "A_KEY" }];
      await writeWorld(db, { settings: { timeZone: "Asia/Tokyo", summarizeProviders: chain } });
      // Before any summarize step: the settings name a chain.
      equal((await layer(db).siteMeta()).summariesEnabled, true);
      const step = (slot: string, output: object) =>
        drizzleOver(db)
          .insert(runSteps)
          .values({
            slot,
            step: "summarize",
            status: "done",
            attempts: 1,
            output: JSON.stringify(output),
            finishedAt: NOW,
          });
      // The last summarize step had no model (skipped): no writer, whatever settings name.
      await step("20261119T1300", { drafted: [], failed: [], skipped: true });
      equal((await layer(db).siteMeta()).summariesEnabled, false);
      const none = await topicOf(layer(db), "today-slug");
      equal(none.summary, { status: "none", reason: "no_writer", expectedAt: null });
      // A model outside settings still writes.
      equal((await layer(db, NOW, true).siteMeta()).summariesEnabled, true);
      // A later step that had a model, though every call failed: a writer, summary pending.
      await step("20261119T1400", { drafted: [], failed: ["t1"], skipped: false });
      equal((await layer(db).siteMeta()).summariesEnabled, true);
      equal((await topicOf(layer(db), "today-slug")).summary.status, "none");
      ok((await topicOf(layer(db), "today-slug")).summary.reason !== "no_writer");
    },
  );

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
    const db = await open();
    await writeWorld(db, { settings: { ...WORLD_SETTINGS, classifiedsShown: 10 } });
    const write = drizzleOver(db);
    await write.update(echoes).set({ topicId: "pair" }).where(eq(echoes.id, "n2"));
    await write.update(echoes).set({ topicId: null }).where(eq(echoes.id, "p2"));
    const e = await layer(db).edition();
    ok(e?.classifieds.items.some((i) => i.id === "p1"));
  });

  check(
    "siteMeta: privacyChangedAt is when a value the privacy page states last changed (#467)",
    async () => {
      const zone = { timeZone: "Asia/Tokyo" };
      const row = (settings: Record<string, unknown>, changedAt: number) => (db: Db) =>
        db
          .insert(settingsHistory)
          .values({ json: JSON.stringify({ ...zone, ...settings }), changedAt });
      // The seed, then another setting, then the bounce limit, then another setting again.
      const meta = await (
        await changed(async (db) => {
          await db.delete(settingsHistory);
          await row({}, at(17, 1))(db);
          await row({ waveThreshold: 4 }, at(18, 2))(db);
          await row({ waveThreshold: 4, mailBouncesToStop: 5 }, at(18, 9, 30))(db);
          await row({ waveThreshold: 5, mailBouncesToStop: 5 }, at(19, 3))(db);
        })
      ).siteMeta();
      equal(meta.privacyChangedAt, "2026-11-18T18:30:00+09:00");
      // Only the seed and changes to other settings: never.
      const none = await (
        await changed(async (db) => {
          await db.delete(settingsHistory);
          await row({}, at(17, 1))(db);
          await row({ waveThreshold: 4 }, at(18, 2))(db);
        })
      ).siteMeta();
      equal(none.privacyChangedAt, null);
      // Turning news images on adds a line to the page (ADR 0031, section 8).
      const images = await (
        await changed(async (db) => {
          await db.delete(settingsHistory);
          await row({}, at(17, 1))(db);
          await row({ newsImages: true }, at(18, 4))(db);
          await row({ newsImages: true, waveThreshold: 4 }, at(19, 3))(db);
        })
      ).siteMeta();
      equal(images.privacyChangedAt, "2026-11-18T13:00:00+09:00");
    },
  );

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

  // ---------------------------------------------- editions by date (#144)

  /** Every slot from `from` to `to`, both included, `minutes` apart. */
  const every = (from: number, to: number, minutes: number) => {
    const slots: string[] = [];
    for (let ms = from; ms <= to; ms += minutes * 60_000) slots.push(slotId(ms, minutes));
    return slots;
  };
  /** Four waves; which is tallest changes by the run, and the last is never in the top three. */
  const waves = (formedAt: number) => ({
    a: { formedAt, height: (slot: string) => 50 + (Number(slot.slice(9, 11)) % 5) * 10 },
    b: { formedAt, height: () => 75 },
    c: { formedAt, height: () => 65.5 },
    d: { formedAt, height: () => 1 },
  });
  const offered = async (q: ReadQueries): Promise<string[]> => {
    const days = (await q.editionList())?.days.map((d) => d.day) ?? [];
    const lists = await Promise.all(days.map((day) => q.editionList({ day })));
    return lists.flatMap(
      (l) => l?.slots.filter((s) => s.status === "printed").map((s) => s.slot) ?? [],
    );
  };
  /** The list's paper and the edition it opens say the same of every finished run. */
  const agree = async (q: ReadQueries): Promise<number> => {
    const days = (await q.editionList())?.days ?? [];
    let papers = 0;
    for (const { day, exists } of days) {
      const list = await q.editionList({ day });
      equal([day, list?.slots.some((s) => s.status === "printed")], [day, exists]);
      for (const paper of list?.slots ?? []) {
        const e = await q.edition({ slot: paper.slot });
        if (paper.status !== "printed") {
          equal([paper.slot, e, paper.waveCount, paper.top], [paper.slot, null, 0, []]);
          continue;
        }
        papers++;
        equal([e?.slot, e?.startsAt, e?.label], [paper.slot, paper.startsAt, paper.label]);
        equal([e?.waveCount, e?.ranking.length], [paper.waveCount, paper.waveCount]);
        equal(
          paper.top,
          e?.ranking.slice(0, 3).map((r) => ({
            height: r.height,
            formedToday: e.tideTable.some((t) => t.slug === r.slug),
          })),
        );
        const heights = e?.ranking.map((r) => r.height) ?? [];
        equal(
          heights,
          [...heights].sort((x, y) => y - x),
        );
      }
    }
    return papers;
  };

  check("editions: a day and a time name one run, and its paper is that edition", async () => {
    const papers = await agree(await read());
    // Every finished run of the world: 27 hours, without the failed and the missing one.
    equal(papers, 25);
    const list = await (await read()).editionList({ day: "2026-11-18" });
    const slot = list?.slots.find((s) => s.label === "23:00")?.slot ?? "";
    equal(slot, "20261118T1400");
    const e = await (await read()).edition({ slot });
    equal(
      e?.ranking.map((r) => [r.rank, r.slug, r.height, r.state]),
      [
        [1, "fall-slug", 75, "up"],
        [2, "rise-slug", 70, "up"],
        [3, "gone-slug", 50, "up"],
        [4, "again-slug", 40, "up"],
        [5, "flat-slug", 20, "up"],
      ],
    );
  });

  check("editions: what edits did since the run does not change who was up in it", async () => {
    const was = await (await read()).edition();
    // How `docs/schema.md` writes a move out of `draft`: a split leaves it in
    // place, a reassignment names it as the echo's previous topic.
    for (const [kind, topicId, otherTopicId] of [
      ["split", "draft", "pair"],
      ["reassign", "pair", "draft"],
    ] as const) {
      const q = await changed(async (db) => {
        await merge(db, "rise", "today");
        await db.update(topics).set({ state: "flat" }).where(eq(topics.id, "fall"));
        for (const echoId of ["d1", "d2"]) {
          await db.update(echoes).set({ topicId: "pair" }).where(eq(echoes.id, echoId));
          await db
            .insert(topicEdits)
            .values({ kind, topicId, otherTopicId, echoId, editor: "ed", at: at(19, 6, 2) });
        }
      });
      const now = await q.edition();
      const rows = (e: typeof now) =>
        e?.ranking.map((r) => [r.rank, r.slug, r.height, r.state, r.sourceCount]);
      equal(rows(now), rows(was));
      equal([kind, now?.ranking.at(-1)?.sourceHeadline.text], [kind, "A draft rule"]);
      equal(await agree(q), 25);
    }
  });

  check("editions: a wave nothing names is in neither the edition nor its list", async () => {
    // No edit is written for this move, so no echo leads back to `draft`.
    const q = await changed((db) =>
      db.update(echoes).set({ topicId: "pair" }).where(eq(echoes.topicId, "draft")),
    );
    equal((await q.edition())?.waveCount, 5);
    equal(await agree(q), 25);
    // Nor one that the topics table does not call a wave.
    const unformed = await changed((db) =>
      db.update(topics).set({ formedAt: null }).where(eq(topics.id, "fall")),
    );
    equal((await unformed.edition())?.waveCount, 5);
    equal(await agree(unformed), 25);
  });

  check("editions: the three bars are the three tallest of that run, tallest first", async () => {
    const db = await open();
    const from = Date.UTC(2026, 10, 18, 22);
    const slots = every(from, Date.UTC(2026, 10, 19, 2), 60);
    await writeRuns(db, {
      settings: { timeZone: "UTC" },
      runs: slots.map((slot) => ({ slot, status: "done" })),
      waves: waves(from),
    });
    const q = layer(db, Date.UTC(2026, 10, 19, 2, 30));
    const list = await q.editionList({ day: "2026-11-19" });
    const tops = list?.slots.filter((s) => s.status === "printed").map((s) => s.top);
    equal(
      tops?.map((top) => top.map((t) => t.height)),
      [
        [75, 65.5, 50],
        [75, 65.5, 60],
        [75, 70, 65.5],
      ],
    );
    equal(await agree(q), 5);
  });

  check("editions: the 7 days are the site's calendar days, across a clock change", async () => {
    const zone = "America/New_York";
    // The clocks go back at 06:00 UTC on 1 November 2026: that day has 25 hours.
    const runs = every(Date.UTC(2026, 9, 30, 0), Date.UTC(2026, 10, 8, 4), 60);
    const db = await open();
    await writeRuns(db, {
      settings: { timeZone: zone },
      runs: runs.map((slot) => ({ slot, status: "done" })),
      waves: { a: waves(Date.UTC(2026, 9, 30)).a },
    });
    // 23:30 on 7 November in New York, already the 8th in UTC.
    const q = layer(db, Date.UTC(2026, 10, 8, 4, 30));
    equal(
      (await q.editionList())?.days.map((d) => d.day),
      ["07", "06", "05", "04", "03", "02", "01"].map((d) => `2026-11-${d}`),
    );
    const first = "20261101T0400";
    equal((await q.edition({ slot: first }))?.startsAt, "2026-11-01T00:00:00-04:00");
    equal(await q.edition({ slot: "20261101T0300" }), null);
    equal(await q.editionList({ day: "2026-10-31" }), null);
    equal((await q.edition({ slot: "20261108T0400" }))?.label, "23:00");
    // The hour that came twice is two editions with one label.
    const day = await q.editionList({ day: "2026-11-01" });
    equal(day?.slots.length, 25);
    equal(
      day?.slots.filter((s) => s.label === "01:00").map((s) => [s.slot, s.startsAt]),
      [
        ["20261101T0500", "2026-11-01T01:00:00-04:00"],
        ["20261101T0600", "2026-11-01T01:00:00-05:00"],
      ],
    );
    equal(await agree(q), 7 * 24 + 1);
    // Half an hour later it is the 8th, and the 1st is no longer offered.
    const next = layer(db, Date.UTC(2026, 10, 8, 5));
    equal(await next.edition({ slot: first }), null);
    equal(await next.edition({ slot: "20261102T0400" }), null);
    equal((await next.edition({ slot: "20261102T0500" }))?.label, "00:00");
    equal(await next.editionList({ day: "2026-11-01" }), null);
    // And where an hour is skipped (8 March), the day has 23.
    const spring = await open();
    const march = every(Date.UTC(2026, 2, 7, 0), Date.UTC(2026, 2, 15, 3), 60);
    await writeRuns(spring, {
      settings: { timeZone: zone },
      runs: march.map((slot) => ({ slot, status: "done" })),
      waves: { a: waves(Date.UTC(2026, 2, 7)).a },
    });
    const s = layer(spring, Date.UTC(2026, 2, 15, 3, 30));
    equal((await s.editionList({ day: "2026-03-08" }))?.slots.length, 23);
    equal((await s.edition({ slot: "20260308T0500" }))?.label, "00:00");
    equal(await s.edition({ slot: "20260308T0400" }), null);
    equal(await agree(s), 7 * 24 - 1);
  });

  check("editions: an older run stays stored, and is no edition, the latest included", async () => {
    const db = await open();
    await writeWorld(db);
    const stored = async () =>
      JSON.stringify([
        await db.all("SELECT * FROM runs ORDER BY slot"),
        await db.all("SELECT * FROM wave_points ORDER BY slot, topic_id"),
      ]);
    const before = await stored();
    // The site stopped: ten days on, its last run is out of the 7 days.
    const q = layer(db, NOW + 10 * DAY);
    equal([await q.edition({ slot: BOARD }), await q.edition()], [null, null]);
    equal(await offered(q), []);
    const days = (await q.editionList())?.days ?? [];
    equal([days.length, days[0]?.day, days.some((d) => d.exists)], [7, "2026-11-29", false]);
    // So does the front page's card; what is not an edition is still there.
    for (const lang of langs) {
      equal(await q.shareCard({ kind: "site", card: "front", lang }), {
        card: "front",
        lang,
        edition: null,
        waveCount: 0,
        formedToday: 0,
        top: [],
      });
    }
    equal((await q.siteMeta()).lastSlot, BOARD);
    equal((await topicOf(q, "rise-slug")).rank, 1);
    equal(await stored(), before);
  });

  check("editions: the latest is the latest finished run, whatever ran after it", async () => {
    const db = await open();
    await writeRuns(db, {
      settings: { timeZone: "UTC", editionDays: 2 },
      runs: [
        { slot: "20261117T2300", status: "done" },
        { slot: "20261119T0100", status: "failed" },
        { slot: "20261119T0200", status: "running" },
      ],
      waves: waves(Date.UTC(2026, 10, 17)),
    });
    equal((await layer(db, at(18, 23, 59)).edition())?.slot, "20261117T2300");
    equal(await layer(db, at(19, 2, 5)).edition(), null);
  });

  check("editions: a run dated ahead of the site's today is none of its days", async () => {
    const q = await read(at(18, 14));
    equal(await q.edition({ slot: BOARD }), null);
    // It is not older than the days offered either: still the latest.
    equal((await q.edition())?.slot, BOARD);
    // And the contract checks take it.
    const probe = { ...nothing, groupIds: [] };
    for (const c of readContractChecks(q, probe)) c.schema.parse(await c.run());
  });

  // ------------------------------------------------- the editionDays setting

  const store = (db: Database, settings: Record<string, unknown>) =>
    drizzleOver(db)
      .update(settingsTable)
      .set({ json: JSON.stringify(settings) });

  /**
   * One finished run, and the first instant at which its day is no longer
   * among the last `editionDays`: midnight in the zone, so not a whole number
   * of 24 hours after it where the clocks change in between.
   */
  const windows: readonly [string, string, string, readonly (readonly [number, number])[]][] = [
    [
      "America/New_York, the 25-hour day",
      "America/New_York",
      "20261101T0400",
      [
        [1, Date.UTC(2026, 10, 2, 5)],
        [7, Date.UTC(2026, 10, 8, 5)],
        [EDITION_DAYS_MAX, Date.UTC(2026, 11, 1, 5)],
      ],
    ],
    [
      "America/New_York, the 23-hour day",
      "America/New_York",
      "20260308T0500",
      [
        [1, Date.UTC(2026, 2, 9, 4)],
        [2, Date.UTC(2026, 2, 10, 4)],
        [EDITION_DAYS_MAX, Date.UTC(2026, 3, 7, 4)],
      ],
    ],
    [
      "America/New_York, the last hour of the day before a clock change",
      "America/New_York",
      "20261101T0300",
      [
        [1, Date.UTC(2026, 10, 1, 4)],
        [2, Date.UTC(2026, 10, 2, 5)],
      ],
    ],
    [
      "Asia/Kolkata",
      "Asia/Kolkata",
      "20261117T1900",
      [
        [1, Date.UTC(2026, 10, 18, 18, 30)],
        [7, Date.UTC(2026, 10, 24, 18, 30)],
        [EDITION_DAYS_MAX, Date.UTC(2026, 11, 17, 18, 30)],
      ],
    ],
  ];
  for (const [name, timeZone, slot, edges] of windows) {
    check(
      `editionDays: the exact edge of the days, for the latest and by slot: ${name}`,
      async () => {
        const db = await open();
        await writeRuns(db, {
          settings: { timeZone },
          runs: [{ slot, status: "done" }],
          waves: waves(slotStart(slot)),
        });
        for (const [editionDays, end] of edges) {
          await store(db, { timeZone, editionDays });
          const shown = async (now: number) => {
            const q = layer(db, now);
            const { days = [] } = (await q.editionList()) ?? {};
            const day = days.at(-1);
            const card = await q.shareCard({ kind: "site", card: "front", lang: "en" });
            return {
              days: days.length,
              oldest: day?.exists,
              list: (await q.editionList({ day: day?.day ?? "" }))?.slots.filter(
                (s) => s.status === "printed",
              ).length,
              offered: await offered(q),
              papers: await agree(q),
              latest: (await q.edition())?.slot ?? null,
              bySlot: (await q.edition({ slot }))?.slot ?? null,
              card: card?.card === "front" ? (card.edition?.slot ?? null) : undefined,
            };
          };
          const days = editionDays;
          equal(await shown(end - 1), {
            days,
            oldest: true,
            list: 1,
            offered: [slot],
            papers: 1,
            latest: slot,
            bySlot: slot,
            card: slot,
          });
          equal(await shown(end), {
            days,
            oldest: false,
            list: 0,
            offered: [],
            papers: 0,
            latest: null,
            bySlot: null,
            card: null,
          });
        }
      },
    );
  }

  check("editionDays: a changed setting changes the list, the days and the editions", async () => {
    const timeZone = "America/New_York";
    const settings = { timeZone, runIntervalMinutes: 720 };
    const all = every(Date.UTC(2026, 9, 10), Date.UTC(2026, 10, 18, 12), 720);
    const db = await open();
    await writeRuns(db, {
      settings,
      runs: all.map((slot) => ({ slot, status: "done" })),
      waves: { a: waves(Date.UTC(2026, 9, 10)).a },
    });
    // 08:00 on 18 November in New York: the 12:00 UTC run (07:00) is the latest.
    const now = Date.UTC(2026, 10, 18, 13);
    for (const [editionDays, oldest] of [
      [1, "2026-11-18"],
      [2, "2026-11-17"],
      [7, "2026-11-12"],
      [undefined, "2026-11-12"],
      [EDITION_DAYS_MAX, "2026-10-20"],
    ] as const) {
      await store(db, editionDays === undefined ? settings : { ...settings, editionDays });
      const q = layer(db, now);
      const count = editionDays ?? 7;
      const days = (await q.editionList())?.days ?? [];
      equal([days.length, days[0]?.day, days.at(-1)?.day], [count, "2026-11-18", oldest]);
      ok(days.every((d) => d.exists));
      const papers = await offered(q);
      // Two runs a day (07:00 and 19:00, an hour later before the clock change), one so far today.
      equal([papers.length, papers.includes(all.at(-1) ?? "")], [2 * count - 1, true]);
      equal(await agree(q), papers.length);
      // Each run is an edition exactly when the list offers it.
      const open = [];
      for (const slot of all) if ((await q.edition({ slot })) !== null) open.push(slot);
      equal(open, [...papers].sort());
      const before = new Date(Date.parse(`${oldest}T00:00:00Z`) - DAY).toISOString().slice(0, 10);
      equal(await q.editionList({ day: before }), null);
      ok((await q.editionList({ day: oldest })) !== null);
      const probe = { ...nothing, editionDays: count, days: [oldest], groupIds: [] };
      for (const c of readContractChecks(q, probe)) c.schema.parse(await c.run());
    }
  });

  check("editions: at 45 minutes, a date and a time still name their own run", async () => {
    const db = await open();
    // 45 minutes from the epoch: a local day does not start on a slot.
    const all = every(Date.UTC(2026, 10, 17, 18), Date.UTC(2026, 10, 19, 9), 45);
    const [failed = "", running = ""] = [all[40], all.at(-1)];
    await writeRuns(db, {
      settings: { timeZone: "Asia/Kolkata", runIntervalMinutes: 45 },
      intervals: [{ minutes: 45, from: 1 }],
      runs: all.map((slot) => ({
        slot,
        status: slot === failed ? "failed" : slot === running ? "running" : "done",
      })),
      // Formed on the 18th in Kolkata, still the 17th in UTC.
      waves: waves(Date.UTC(2026, 10, 17, 20)),
    });
    const q = layer(db, slotStart(running) + 60_000);
    const day = await q.editionList({ day: "2026-11-18" });
    equal(day?.slots.length, 32);
    equal(day?.slots[0]?.startsAt, "2026-11-18T00:15:00+05:30");
    equal(day?.slots.at(-1)?.startsAt, "2026-11-18T23:30:00+05:30");
    for (const [i, s] of (day?.slots ?? []).entries()) {
      equal(Date.parse(s.startsAt), Date.parse(day?.slots[0]?.startsAt ?? "") + i * 45 * 60_000);
    }
    // The run that failed and the one still going are empty slots, not errors.
    const lists = await Promise.all(
      ["2026-11-18", "2026-11-19"].map((d) => q.editionList({ day: d })),
    );
    const of = (slot: string) => lists.flatMap((l) => l?.slots ?? []).find((s) => s.slot === slot);
    equal([of(failed)?.status, of(failed)?.waveCount, of(failed)?.top], ["missed", 0, []]);
    equal([of(running)?.status, of(running)?.top], ["upcoming", []]);
    equal([await q.edition({ slot: failed }), await q.edition({ slot: running })], [null, null]);
    ok((await agree(q)) > 40);
  });

  check(
    "editions: an hourly slot of the day before is not in a day that starts at :30",
    async () => {
      const db = await open();
      const all = every(Date.UTC(2026, 10, 17, 12), Date.UTC(2026, 10, 19, 5), 60);
      await writeRuns(db, {
        settings: { timeZone: "Asia/Kolkata" },
        intervals: [{ minutes: 60, from: 1 }],
        runs: all.map((slot) => ({ slot, status: "done" })),
        waves: { a: waves(1).a },
      });
      const q = layer(db, Date.UTC(2026, 10, 19, 5, 30));
      const day = await q.editionList({ day: "2026-11-18" });
      equal([day?.slots[0]?.label, day?.slots.length], ["00:30", 24]);
      ok((await agree(q)) > 24);
    },
  );

  check(
    "editions: a run of another interval that did not finish is an empty slot too",
    async () => {
      const db = await open();
      // No settings history says when it was 20 minutes.
      await writeRuns(db, {
        settings: { timeZone: "UTC" },
        runs: [
          { slot: "20261119T0100", status: "done" },
          { slot: "20261119T0120", status: "failed" },
          { slot: "20261119T0140", status: "done" },
        ],
        waves: waves(Date.UTC(2026, 10, 19)),
      });
      const q = layer(db, Date.UTC(2026, 10, 19, 2, 30));
      const list = await q.editionList();
      equal(
        list?.slots.slice(0, 4).map((s) => [s.slot, s.status, s.top.length]),
        [
          ["20261119T0100", "printed", 3],
          ["20261119T0120", "missed", 0],
          ["20261119T0140", "printed", 3],
          ["20261119T0200", "upcoming", 0],
        ],
      );
      equal(await agree(q), 2);
    },
  );

  check("editions: the interval in force is the one a change found mid-slot", async () => {
    const db = await open();
    // Changed at 03:05 from 120 to 30 minutes: a tick then is in the 03:00 slot.
    await writeRuns(db, {
      settings: { timeZone: "UTC", runIntervalMinutes: 30 },
      intervals: [
        { minutes: 120, from: 1 },
        { minutes: 30, from: Date.UTC(2026, 10, 19, 3, 5) },
      ],
      runs: [{ slot: "20261119T0000", status: "done" }],
      waves: waves(1),
    });
    const list = await layer(db, Date.UTC(2026, 10, 19, 4, 10)).editionList();
    equal(
      list?.slots.slice(0, 6).map((s) => [s.slot, s.status]),
      [
        ["20261119T0000", "printed"],
        ["20261119T0200", "missed"],
        ["20261119T0300", "missed"],
        ["20261119T0330", "missed"],
        ["20261119T0400", "upcoming"],
        ["20261119T0430", "upcoming"],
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

  check(
    "topic: a source's headline is named without its link, by a title with none first",
    async () => {
      const post = "An older story, as a post https://press.example/older-story?utm_source=feed";
      const linked = await changed((db) =>
        db.update(echoes).set({ title: post }).where(eq(echoes.id, "o1")),
      );
      equal((await topicOf(linked, "rise-slug")).sourceHeadline.text, "Another older story");
      const all = await changed(async (db) => {
        for (const id of ["o1", "o2", "r1", "r2", "r3"]) {
          await db.update(echoes).set({ title: post }).where(eq(echoes.id, id));
        }
      });
      equal((await topicOf(all, "rise-slug")).sourceHeadline.text, "An older story, as a post");
    },
  );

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
    // `old` and `older` were merged into it, and `old`'s prediction is the
    // earliest: a merge keeps the earlier prediction (#77).
    equal([t.prediction?.id, t.prediction?.verdicts.map((v) => v.id)], ["p-old", ["v-old"]]);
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
    await writeWorld(db, { settings: { timeZone: "Asia/Tokyo", summarizeProviders: [] } });
    const none = await topicOf(layer(db), "today-slug");
    equal(none.summary, { status: "none", reason: "no_writer", expectedAt: null });
  });

  check("topic: a wave over the summary budget expects its summary on a later run", async () => {
    // The board's select step left four waves waiting; two a run (#513).
    const waitingAt = (place: number) => {
      const waiting = ["w1", "w2", "w3"];
      waiting.splice(place, 0, "today");
      const output = JSON.stringify({ selected: [], waiting });
      return changed(
        (db) =>
          db
            .insert(runSteps)
            .values({
              slot: BOARD,
              step: "select",
              status: "done",
              attempts: 1,
              output,
              finishedAt: at(19, 5, 1),
            })
            .onConflictDoUpdate({ target: [runSteps.slot, runSteps.step], set: { output } }),
        { timeZone: "Asia/Tokyo", summariesPerRun: 2 },
      );
    };
    const expected = async (place: number) => {
      const page = await topicOf(await waitingAt(place), "today-slug");
      return page.summary.status === "none" ? page.summary.expectedAt : "summary";
    };
    // Places 0 and 1 go on the next run, 2 and 3 on the one after.
    equal(await expected(1), "2026-11-19T16:00:00+09:00");
    equal(await expected(2), "2026-11-19T17:00:00+09:00");
    equal(await expected(3), "2026-11-19T17:00:00+09:00");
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
      const db = await open();
      await writeWorld(db, { settings: { ...WORLD_SETTINGS, overdueGraceDays: grace } });
      const r = await layer(db, now).trackRecord();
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
        // By layer, then id.
        ["forum_a", "reporting", tokyo(at(19, 3)), tokyo(at(19, 5))],
        ["labs_c", "failing", tokyo(at(19, 4)), tokyo(at(19, 3))],
        ["papers_d", "off", tokyo(at(19, 5)), tokyo(at(19, 5))],
        ["never_e", "not_scanned", tokyo(at(18, 2)), null],
        ["press_b", "late", tokyo(at(19, 5)), tokyo(at(19, 4))],
      ],
    );
    const forum = list.groups[0];
    equal([forum?.echoesToday, forum?.echoes14d], [4, 7]);
    equal([forum?.role, forum?.category, forum?.members], ["first_hand", "forum", 2]);
    equal(forum?.description, [
      { lang: "en", text: "A forum about chips" },
      { lang: "zh", text: "一个论坛" },
    ]);
  });

  check("sources: with no facts stored there is none, and no group is made up", async () => {
    const q = await changed((db) => db.delete(sourceFacts));
    equal(await q.sources(), { lastSlot: BOARD, reporting: 0, groups: [] });
    equal(await q.source("forum_a"), null);
    // The rows still name the groups.
    const [first] = (await q.echoes({ limit: 2 })).single.items.slice(1);
    equal([first?.groupId, first?.groupName], ["forum_a", "Forum A"]);
  });

  check("sources: what is a source, read from the stored rows", async () => {
    const db = await open();
    const write = drizzleOver(db);
    await write.insert(settingsTable).values({
      id: 1,
      json: JSON.stringify({ languages: ["en"] }),
      updatedAt: 1,
    });
    // With the tables empty there is no source, and the answer is the contract's.
    const none = await layer(db).sources();
    equal(SourceListSchema.parse(none), none);
    equal(none, { lastSlot: null, reporting: 0, groups: [] });

    await write.insert(sourceGroups).values([
      { id: "bare", name: "No facts", layer: 1 },
      { id: "check3", name: "Layer three", layer: 3 },
      { id: "three", name: "Three of us", layer: 2 },
      { id: "itself", name: "Only itself", layer: 1 },
    ]);
    await write.insert(sourceFacts).values([
      { groupId: "check3", category: "reference" },
      { groupId: "three", category: "press" },
      { groupId: "itself", category: "papers" },
    ]);
    await write.insert(sourceTexts).values([
      { groupId: "check3", lang: "en", description: "Checks only" },
      { groupId: "three", lang: "en", description: "Three outlets" },
      // In none of the settings' languages.
      { groupId: "itself", lang: "ja", description: "日本語だけ" },
      { groupId: "itself", lang: "zh", description: "只有中文" },
    ]);
    // Out of order, as positions may be written.
    await write.insert(sourceMembers).values([
      { groupId: "three", position: 2, name: "Third" },
      { groupId: "three", position: 0, name: "First" },
      { groupId: "three", position: 1, name: "Second" },
    ]);
    const q = layer(db);
    const list = await q.sources();
    equal(SourceListSchema.parse(list), list);
    equal(
      list.groups.map((g) => g.id),
      ["itself", "three"],
    );
    equal([await q.source("bare"), await q.source("check3")], [null, null]);
    equal(
      (await q.search("Checks")).sources.map((s) => s.id),
      [],
    );
    const itself = await q.source("itself");
    const three = await q.source("three");
    for (const detail of [itself, three]) {
      if (detail === null) throw new Error("no source");
      equal(SourceDetailSchema.parse(detail), detail);
      equal(detail.group.members, detail.memberNames.length);
    }
    equal(itself?.group.description, [
      { lang: "zh", text: "只有中文" },
      { lang: "ja", text: "日本語だけ" },
    ]);
    // No member rows: its one member is itself.
    equal([itself?.memberNames, itself?.group.members], [["Only itself"], 1]);
    equal([three?.memberNames, three?.group.members], [["First", "Second", "Third"], 3]);
    equal(
      [three?.group.role, three?.group.category, itself?.group.role],
      ["relaying", "press", "first_hand"],
    );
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

  // -------------------------------------------------------- display settings

  /** Reads one thing of the written world with its settings, then with each of `stored`. */
  const display = (
    key: keyof typeof DISPLAY | "siteName",
    answer: (q: ReadQueries) => Promise<unknown>,
    inWorld: unknown,
    ...others: readonly (readonly [stored: string | number, answer: unknown])[]
  ) =>
    check(`display setting: ${key}`, async () => {
      const db = await open();
      await writeWorld(db);
      // Each layer is one request's: the next one reads the changed setting.
      equal(await answer(layer(db)), inWorld);
      for (const [stored, expected] of others) {
        await store(db, { ...DISPLAY, ...WORLD_SETTINGS, [key]: stored });
        equal(await answer(layer(db)), expected);
      }
    });

  display("siteName", async (q) => (await q.siteMeta()).siteName, "Breaker Delta", [
    "The Tide",
    "The Tide",
  ]);
  display(
    "trendRuns",
    async (q) => (await q.edition())?.ranking[0]?.trend,
    [94, 96, 98, 100],
    [2, [98, 100]],
    [5, [88, 94, 96, 98, 100]],
  );
  display(
    "relatedWaves",
    async (q) => (await topicOf(q, "rise-slug")).related.map((w) => w.slug),
    ["today-slug", "fall-slug", "gone-slug"],
    [1, ["today-slug"]],
    [0, []],
  );
  display(
    "classifiedsShown",
    async (q) => {
      const c = (await q.edition())?.classifieds;
      return [c?.total, c?.items.map((i) => i.id)];
    },
    [3, ["s2", "s1"]],
    [1, [3, ["s2"]]],
    [3, [3, ["s2", "s1", "s4"]]],
  );
  display(
    "recentScans",
    async (q) => (await q.source("papers_d"))?.scans.map((s) => s.slot),
    ["20261119T0300", "20261119T0400", BOARD],
    [1, [BOARD]],
    [4, ["20261119T0200", "20261119T0300", "20261119T0400", BOARD]],
  );
  display(
    "failingAfterMissed",
    async (q) => {
      const { groups } = await q.sources();
      const state = (id: string) => groups.find((g) => g.id === id)?.status.state;
      return ["forum_a", "press_b", "labs_c"].map(state);
    },
    ["reporting", "late", "failing"],
    [3, ["reporting", "late", "late"]],
    [1, ["reporting", "failing", "failing"]],
  );
  display(
    "stubDays",
    async (q) => {
      const v = (await q.edition())?.verdicts;
      return [v?.due, v?.recent].map((stubs) => stubs?.map((s) => s.predictionId));
    },
    [
      ["p-gone", "p-fall"],
      ["p-flat", "p-old"],
    ],
    [
      8,
      [
        ["p-gone", "p-fall", "p-rise"],
        ["p-flat", "p-old"],
      ],
    ],
    [1, [["p-gone", "p-fall"], ["p-flat"]]],
  );
  display(
    "overdueGraceDays",
    async (q) => (await q.trackRecord()).overdue.map((row) => row.prediction.id),
    ["p-gone"],
    [5, []],
    [0, ["p-gone", "p-fall"]],
  );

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
