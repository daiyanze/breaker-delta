import { Database as SQLite } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { slotId } from "@bd/core";
import { sqliteDatabase } from "@bd/db/bun";
import { readContractChecks, seaStateFor } from "@bd/fixtures/contract";
import type { Database, SqlValue } from "@bd/ports";
import { sql } from "drizzle-orm";
import { migrate } from "../../pipeline/src/local/migrate.ts";
import { SEED_START, seedRun } from "../../pipeline/src/local/seed.ts";
import { d1Limited } from "../../pipeline/test/helpers.ts";
import { createSite } from "../src/core/site.ts";
import { queryContext, readOnly } from "../src/queries/context.ts";
import { seaState } from "../src/queries/editions.ts";
import { createDatabaseReadQueries } from "../src/queries/index.ts";
import { narrowBy, rangesIn } from "../src/queries/search.ts";
import { say, WORD_KEYS } from "../src/queries/words.ts";
import { queryChecks } from "./checks.ts";
import { BOARD, DAY, NOW, SITE, writeRuns, writeWorld } from "./world.ts";

function open(): Database {
  const sqlite = new SQLite(":memory:");
  migrate(sqlite);
  // Refuses more than 100 bound values in a statement, as D1 does.
  return d1Limited(sqliteDatabase(sqlite));
}

describe("the database query layer on bun:sqlite", () => {
  for (const check of queryChecks(async () => open())) test(check.name, () => check.run());
});

/** Every query of the layer, with every option. */
async function callAll(db: Database): Promise<void> {
  const q = createDatabaseReadQueries({ db, clock: { now: () => NOW }, site: SITE });
  await q.siteMeta();
  await q.edition();
  await q.edition({ slot: BOARD });
  await q.editionList();
  await q.editionList({ day: "2026-11-18" });
  await q.changes();
  await q.changes({ before: BOARD, types: ["corrected"] });
  for (const slug of ["rise-slug", "gone-slug", "flat-slug", "old-slug", "today-slug"]) {
    await q.topic(slug);
  }
  await q.echoes({ limit: 1 });
  await q.trackRecord();
  await q.sources();
  await q.source("forum_a");
  await q.search("chip");
  await q.shareCard({ kind: "topic", slug: "rise-slug", lang: "en" });
  await q.shareCard({ kind: "site", card: "front", lang: "en" });
  await q.shareCard({ kind: "site", card: "track_record", lang: "en" });
}

/**
 * The rows the pipeline itself writes: three runs over the scrubbed fixture
 * sources with the fake model, as the preview seed has them (#41).
 */
describe("on a database the pipeline wrote", () => {
  test("every contract check passes, and the pages agree with each other", async () => {
    const { sqlite, ticks } = await seedRun();
    const db = d1Limited(sqliteDatabase(sqlite));
    const now = SEED_START + 2 * 60 * 60_000 + 60_000;
    const site = { ...SITE, writerOutsideSettings: true };
    const q = createDatabaseReadQueries({ db, clock: { now: () => now }, site });
    const ids = (sql: string) =>
      sqlite
        .query(sql)
        .values()
        .map(([id]) => String(id));
    const slugs = ids("SELECT slug FROM topics WHERE state <> 'echo'");
    const langs = ["en", "zh", "ja"] as const;
    const probes = {
      editionDays: 7,
      slots: ticks.map((t) => t.slot),
      days: ["2026-11-20"],
      slugs,
      groupIds: SITE.sources.map((s) => s.id),
      queries: ["a", "fixture"],
      shareCards: slugs.flatMap((slug) =>
        langs.map((lang) => ({ kind: "topic" as const, slug, lang })),
      ),
    };
    expect(slugs.length).toBeGreaterThan(0);
    for (const check of readContractChecks(q, probes)) {
      const value = await check.run();
      expect(check.schema.parse(value)).toEqual(value);
    }
    const edition = await q.edition();
    expect(edition?.slot).toBe(ticks.at(-1)?.slot);
    expect(edition?.ranking.map((r) => r.rank)).toEqual(edition?.ranking.map((_, i) => i + 1));
    expect(edition?.ranking.length).toBe(slugs.length);
    for (const row of edition?.ranking ?? []) {
      const found = await q.topic(row.slug);
      if (found?.kind !== "topic") throw new Error(`no page for ${row.slug}`);
      expect(found.topic.rank).toBe(row.rank);
      expect(found.topic.height).toBe(row.height);
      expect(found.topic.clippings).toHaveLength(row.echoCount);
      expect(new Set(found.topic.clippings.map((c) => c.groupId)).size).toBe(row.sourceCount);
    }
    const summaries = ids("SELECT id FROM summaries WHERE status = 'published'");
    const record = await q.trackRecord();
    expect(record.byWriter.reduce((n, w) => n + w.summaries, 0)).toBe(summaries.length);
    sqlite.close();
  });
});

describe("the pages of a site whose last run is too old to be an edition (editionDays)", () => {
  test("each answers, in every language, and changes no row", async () => {
    const sqlite = new SQLite(":memory:");
    migrate(sqlite);
    const db = sqliteDatabase(sqlite);
    await writeWorld(db);
    const before = Bun.hash(sqlite.serialize());
    const clock = { now: () => NOW + 10 * DAY };
    const queries = createDatabaseReadQueries({ db, clock, site: SITE });
    expect([(await queries.siteMeta()).lastSlot, await queries.edition()]).toEqual([BOARD, null]);
    const site = createSite(() => queries);
    const slugs = ["rise", "today", "fall", "gone", "again", "draft", "flat"];
    for (const lang of ["", "/zh", "/ja"]) {
      for (const path of ["/", "/record", ...slugs.map((s) => `/topic/${s}-slug`)]) {
        const res = await site.fetch(new Request(`http://site.example${lang}${path}`));
        expect([lang, path, res.status]).toEqual([lang, path, 200]);
        expect(await res.text()).toEndWith("</html>");
      }
    }
    expect(Bun.hash(sqlite.serialize())).toBe(before);
  });
});

// #116, on the database the pages will read: a paper is a run whatever the
// interval, and what it says is what its page says.
describe("the newsstand on the database", () => {
  const HOUR = 60 * 60_000;
  const end = Date.UTC(2026, 10, 19, 6);
  /** A finished run every `minutes`, `count` of them up to `to`. */
  const slots = (minutes: number, count: number, to = end) =>
    Array.from({ length: count }, (_, i) => slotId(to - (count - 1 - i) * minutes * 60_000, 1));
  const worlds = [
    { name: "every 30 minutes", minutes: 30, runs: slots(30, 20) },
    { name: "every 3 hours", minutes: 180, runs: slots(180, 20) },
    {
      name: "hourly, then every 3 hours",
      minutes: 180,
      intervals: [
        { minutes: 60, from: end - 40 * HOUR },
        { minutes: 180, from: end - 12 * HOUR + 1 },
      ],
      runs: [...slots(60, 10, end - 12 * HOUR), ...slots(180, 4)],
    },
  ];
  for (const { name, minutes, runs, intervals } of worlds) {
    test(`${name}: the last 12 runs, each paper's bars its own page's three tallest`, async () => {
      const sqlite = new SQLite(":memory:");
      migrate(sqlite);
      const db = d1Limited(sqliteDatabase(sqlite));
      const height = (base: number) => (slot: string) => base - runs.indexOf(slot);
      await writeRuns(db, {
        settings: { runIntervalMinutes: minutes, timeZone: "UTC" },
        ...(intervals === undefined ? {} : { intervals }),
        runs: runs.map((slot) => ({ slot, status: "done" as const })),
        waves: Object.fromEntries(
          [190, 150, 110, 70].map((base) => [
            `w${base}`,
            { formedAt: end - 100 * HOUR, height: height(base) },
          ]),
        ),
      });
      const queries = createDatabaseReadQueries({
        db,
        clock: { now: () => end + 10 * 60_000 },
        site: SITE,
      });
      const site = createSite(() => queries);
      const get = async (path: string) =>
        (await site.fetch(new Request(`http://site.example${path}`))).text();
      const front = await get("/");
      const onStand = front.slice(0, front.indexOf('<div class="Newsstand-issues">'));
      const papers = [...onStand.matchAll(/<a class="EditionPaper" href="([^"]+)"[\s\S]*?<\/a>/g)];
      expect(papers.map((m) => m[1])).toEqual(
        runs
          .slice(-12)
          .reverse()
          .map((slot) => `/edition/${slot}`),
      );
      // The drawer (#117): a place per slot of the day the list has, whatever
      // the interval and its change, a paper only for a run that printed.
      const today = await queries.editionList();
      const drawer = front.slice(front.indexOf('<details class="BackIssues"'));
      const places = [
        ...drawer.matchAll(/<li class="BackIssues-place"><(a|span) class="(\w+)(?:-(\w+))?"/g),
      ];
      expect(places.map((m) => (m[1] === "a" ? "printed" : m[3]))).toEqual(
        (today?.slots ?? []).map(
          (s) => ({ printed: "printed", upcoming: "later", missed: "missed" })[s.status],
        ),
      );
      expect(places.length).toBeGreaterThan(0);
      const next = new Date(end + minutes * 60_000).toISOString().slice(0, 16);
      expect(front).toContain(`<time class="NextEdition-time" datetime="${next}:00+00:00">`);
      for (const [paper, href = ""] of papers) {
        const bars = [...paper.matchAll(/<rect width="([\d.]+)%"/g)].map((m) => Number(m[1]));
        const page = await get(href);
        const heights = [...page.matchAll(/class="IndexRow-number" value="(\d+)"/g)].map((m) =>
          Number(m[1]),
        );
        expect(heights).toHaveLength(4);
        expect([href, bars]).toEqual([href, heights.slice(0, 3).map((h) => h / 2)]);
        // The way back is on every page but the latest edition's.
        const back = page.includes("Newsstand-back");
        expect([href, back]).toEqual([href, href !== papers[0]?.[1]]);
      }
    });
  }

  // #117: the drawer's days and places when a run is a day, and a failed run
  // and a slot with no run, each an empty place.
  for (const [name, minutes, gaps] of [
    ["once a day", 1440, []],
    ["hourly, a run failed and a slot with none", 60, ["fail", "none"]],
  ] as const) {
    test(`the drawer, ${name}: a place per slot, its days the offered ones`, async () => {
      const sqlite = new SQLite(":memory:");
      migrate(sqlite);
      const db = d1Limited(sqliteDatabase(sqlite));
      // A daily run at midnight, its slot's start.
      const all = minutes === 1440 ? slots(minutes, 10, end - 6 * HOUR) : slots(minutes, 10);
      const failed = gaps.length > 0 ? all.at(-3) : undefined;
      const none = gaps.length > 0 ? all.at(-5) : undefined;
      await writeRuns(db, {
        settings: { runIntervalMinutes: minutes, timeZone: "UTC" },
        runs: all
          .filter((slot) => slot !== none)
          .map((slot) => ({
            slot,
            status: slot === failed ? ("failed" as const) : ("done" as const),
          })),
        waves: { w: { formedAt: end - 100 * HOUR, height: () => 100 } },
      });
      const queries = createDatabaseReadQueries({
        db,
        clock: { now: () => end + 10 * 60_000 },
        site: SITE,
      });
      const site = createSite(() => queries);
      const front = await (await site.fetch(new Request("http://site.example/"))).text();
      const drawer = front.slice(front.indexOf('<details class="BackIssues"'));
      const kinds = [
        ...drawer.matchAll(/<li class="BackIssues-place"><(a|span) class="(\w+)(?:-(\w+))?"/g),
      ].map((m) => (m[1] === "a" ? "printed" : m[3]));
      const days = [
        ...drawer.matchAll(/<a class="Filters-item" href="\/\?day=([\d-]+)#back-issues"/g),
      ].map((m) => m[1]);
      const list = await queries.editionList();
      expect(days).toEqual((list?.days ?? []).filter((d) => d.exists).map((d) => d.day));
      if (minutes === 1440) {
        expect(kinds).toEqual(["printed"]);
        expect(days).toHaveLength(7);
      } else {
        expect(kinds.filter((k) => k === "missed")).toHaveLength(2);
        expect(kinds.filter((k) => k === "printed")).toHaveLength(5);
        expect(kinds.filter((k) => k === "later")).toHaveLength(17);
        expect(kinds).toHaveLength(24);
      }
    });
  }
});

describe("an edition's link lasts as long as its day is offered (#116)", () => {
  for (const editionDays of [7, 2]) {
    test(`${editionDays} days with editionDays ${editionDays}, then 404`, async () => {
      const sqlite = new SQLite(":memory:");
      migrate(sqlite);
      const db = sqliteDatabase(sqlite);
      const at = Date.UTC(2026, 10, 19, 6);
      const slot = slotId(at, 1);
      await writeRuns(db, {
        settings: { timeZone: "UTC", editionDays },
        runs: [{ slot, status: "done" }],
        waves: { w: { formedAt: at - DAY, height: () => 100 } },
      });
      const status = async (days: number) => {
        const clock = { now: () => at + days * DAY };
        const queries = createDatabaseReadQueries({ db, clock, site: SITE });
        const site = createSite(() => queries);
        const path = `http://site.example/edition/${slot}`;
        return (await site.fetch(new Request(path))).status;
      };
      expect([await status(0), await status(editionDays - 1)]).toEqual([200, 200]);
      expect([await status(editionDays), await status(editionDays + 1)]).toEqual([404, 404]);
    });
  }
});

describe("the layer never writes (invariant 7)", () => {
  test("every statement is a SELECT, and none goes through run or batch", async () => {
    const db = open();
    await writeWorld(db);
    const sent: string[] = [];
    const refuse = async (): Promise<never> => {
      throw new Error("a write");
    };
    await callAll({
      all: refuse,
      first: refuse,
      values(sql, ...params) {
        sent.push(sql);
        return db.values(sql, ...params);
      },
      run: refuse,
      batch: refuse,
    });
    expect(sent.length).toBeGreaterThan(50);
    for (const sql of sent) {
      expect(sql.trim()).toMatch(/^select\b/i);
      expect(sql).not.toMatch(
        /\b(insert|update|delete|replace|create|drop|alter|pragma|attach)\b/i,
      );
    }
  });

  test("the rows are the same afterwards", async () => {
    const sqlite = new SQLite(":memory:");
    migrate(sqlite);
    const db = sqliteDatabase(sqlite);
    await writeWorld(db);
    const before = sqlite.serialize();
    await callAll(db);
    expect(Bun.hash(sqlite.serialize())).toBe(Bun.hash(before));
  });

  test("a write through the layer's port is refused before it reaches the database", async () => {
    const seen: string[] = [];
    const inner = {
      run: async (sql: string) => {
        seen.push(sql);
        return { changes: 1 };
      },
      batch: async () => {
        seen.push("batch");
      },
    } as unknown as Database;
    const port = readOnly(inner);
    await expect(port.run("DELETE FROM echoes")).rejects.toThrow("only reads");
    await expect(port.batch([{ sql: "DELETE FROM echoes" }])).rejects.toThrow("only reads");
    expect(seen).toEqual([]);
  });

  const WRITES = [
    "DELETE FROM echoes",
    "  delete from echoes returning id",
    "UPDATE topics SET slug = 'x'",
    "INSERT INTO echoes (id) VALUES ('x') RETURNING id",
    "REPLACE INTO settings (id, json, updated_at) VALUES (1, '{}', 1)",
    "PRAGMA writable_schema = 1",
    "CREATE TABLE selected (id)",
    "DROP TABLE echoes",
    "ATTACH 'x.db' AS x",
    "WITH x AS (SELECT 1) DELETE FROM echoes",
    "EXPLAIN SELECT 1",
    "/* select */ DELETE FROM echoes",
    "-- select\nDELETE FROM echoes",
    "SELECT 1; DELETE FROM echoes",
    "selectx FROM echoes",
    "",
  ];
  for (const method of ["all", "first", "values"] as const) {
    test(`${method} refuses anything but one SELECT before it reaches the database`, async () => {
      const seen: string[] = [];
      const answer = async (text: string) => {
        seen.push(text);
        return [];
      };
      const port = readOnly({ all: answer, first: answer, values: answer } as unknown as Database);
      for (const text of WRITES) {
        await expect(port[method](text)).rejects.toThrow("only reads");
      }
      expect(seen).toEqual([]);
      await port[method](" \n SELECT 1");
      await port[method]("select(1)");
      expect(seen).toEqual([" \n SELECT 1", "select(1)"]);
    });
  }

  test("the layer's own database handle cannot delete", async () => {
    const db = open();
    await writeWorld(db);
    const ctx = queryContext({ db, clock: { now: () => NOW }, site: SITE });
    const count = () => db.first<{ n: number }>("SELECT count(*) AS n FROM echoes");
    const before = await count();
    await expect((async () => ctx.db.values(sql`DELETE FROM echoes`))()).rejects.toThrow();
    expect(await count()).toEqual(before);
  });

  test("a request reads the settings and the board once", async () => {
    const db = open();
    await writeWorld(db);
    const sent: string[] = [];
    const counting: Database = {
      ...db,
      values(sql: string, ...params: SqlValue[]) {
        sent.push(sql);
        return db.values(sql, ...params);
      },
    };
    const q = createDatabaseReadQueries({ db: counting, clock: { now: () => NOW }, site: SITE });
    await Promise.all([q.siteMeta(), q.siteMeta(), q.edition(), q.changes(), q.echoes()]);
    const reads = (text: string) => sent.filter((s) => s.includes(text)).length;
    expect(reads('from "settings"')).toBe(1);
    expect(reads('select max("slot") from "runs"')).toBe(1);
  });
});

describe("rules held elsewhere too", () => {
  test("the sea state is the one the contract checks hold", () => {
    for (const n of [0, 1, 2, 3, 4, 5, 40]) expect(seaState(n)).toBe(seaStateFor(n));
  });

  test("every line code writes is in every language, with its values", () => {
    const values = { from: 1, to: 2, count: 3, version: 4 };
    for (const key of WORD_KEYS) {
      const lines = say(key, ["en", "zh", "ja"], values);
      expect(lines.map((l) => l.lang)).toEqual(["en", "zh", "ja"]);
      for (const { text } of lines) {
        expect(text).not.toBe("");
        expect(text).not.toMatch(/[{}]/);
        expect(text.match(/\d+/g)?.sort()).toEqual(lines[0]?.text.match(/\d+/g)?.sort());
      }
    }
  });
});

describe("matching", () => {
  test("ranges are in UTF-16 units of the text as stored", () => {
    expect(rangesIn("Ça, ÇA", "ça")).toEqual([
      { start: 0, end: 2 },
      { start: 4, end: 6 },
    ]);
    expect(rangesIn("🌊 wave WAVE", "wave")).toEqual([
      { start: 3, end: 7 },
      { start: 8, end: 12 },
    ]);
    // Lower-casing would change its length: the ranges after it still fit.
    expect(rangesIn("İ chip", "chip")).toEqual([{ start: 2, end: 6 }]);
    expect(rangesIn("aaa", "aa")).toEqual([{ start: 0, end: 2 }]);
    expect(rangesIn("text", "")).toEqual([]);
  });

  test("the database narrows by a part it folds the same way", () => {
    expect(narrowBy("chip maker")).toBe("chip maker");
    expect(narrowBy("école")).toBe("cole");
    expect(narrowBy("芯片 chip")).toBe("芯片 chip");
    expect(narrowBy("éé")).toBe("");
  });
});
