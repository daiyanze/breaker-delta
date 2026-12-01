import { Database as SQLite } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { seaStateFor } from "@bd/fixtures/contract";
import type { Database, SqlValue } from "@bd/ports";
import { sqliteDatabase } from "../../pipeline/src/local/database.ts";
import { migrate } from "../../pipeline/src/local/migrate.ts";
import { d1Limited } from "../../pipeline/test/helpers.ts";
import { readOnly } from "../src/queries/context.ts";
import { seaState } from "../src/queries/editions.ts";
import { createDatabaseReadQueries } from "../src/queries/index.ts";
import { narrowBy, rangesIn } from "../src/queries/search.ts";
import { say, WORD_KEYS } from "../src/queries/words.ts";
import { queryChecks } from "./checks.ts";
import { BOARD, NOW, SITE, writeWorld } from "./world.ts";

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
    expect(sent.filter((s) => /from "runs".*"status" = \?.*desc/i.test(s))).toHaveLength(1);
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
