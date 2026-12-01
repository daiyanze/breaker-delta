import { Database as SQLite } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { readContractChecks, seaStateFor } from "@bd/fixtures/contract";
import type { Database, SqlValue } from "@bd/ports";
import { sql } from "drizzle-orm";
import { sqliteDatabase } from "../../pipeline/src/local/database.ts";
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
import { BOARD, DAY, NOW, SITE, writeWorld } from "./world.ts";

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
