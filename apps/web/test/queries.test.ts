import { Database as SQLite } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import {
  ArchiveSchema,
  LanguageSchema,
  SourceDetailSchema,
  SourceListSchema,
  TopicLookupSchema,
} from "@bd/contracts";
import { slotId } from "@bd/core";
import { drizzleOver } from "@bd/db";
import { sqliteDatabase } from "@bd/db/bun";
import { readContractChecks, seaStateFor } from "@bd/fixtures/contract";
import type { Database, SqlValue } from "@bd/ports";
import { sql } from "drizzle-orm";
import { queryContext, readOnly } from "../../../packages/queries/src/context.ts";
import { seaState } from "../../../packages/queries/src/editions.ts";
import { createDatabaseReadQueries } from "../../../packages/queries/src/index.ts";
import { narrowBy, rangesIn } from "../../../packages/queries/src/search.ts";
import { say, WORD_KEYS } from "../../../packages/queries/src/words.ts";
import { LEGACY_KEY, legacyImportStep } from "../../pipeline/src/core/legacy-import.ts";
import { syncSources } from "../../pipeline/src/core/sources.ts";
import { migrate } from "../../pipeline/src/local/migrate.ts";
import { SEED_START, seedRun } from "../../pipeline/src/local/seed.ts";
import { LAUNCH_GROUPS, type ListedGroup } from "../../pipeline/src/sources/launch-groups.ts";
import { d1Limited, memoryBlobs } from "../../pipeline/test/helpers.ts";
import { nearestDay } from "../src/core/pages/archive.tsx";
import { createSite } from "../src/core/site.ts";
import { en } from "../src/core/strings/en.ts";
import { queryChecks } from "./checks.ts";
import { BOARD, DAY, NOW, WORLD_SETTINGS, writeRuns, writeWorld } from "./world.ts";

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
  const q = createDatabaseReadQueries({
    db,
    clock: { now: () => NOW },
    writerOutsideSettings: false,
  });
  await q.siteMeta();
  await q.edition();
  await q.edition({ slot: BOARD });
  await q.editionList();
  await q.editionList({ day: "2026-11-18" });
  await q.wavesFormed();
  await q.wavesFormed({ limit: 1 });
  for (const slug of ["rise-slug", "gone-slug", "flat-slug", "old-slug", "today-slug"]) {
    await q.topic(slug);
  }
  await q.sources();
  await q.source("forum_a");
  await q.search("chip");
  await q.shareCard({ kind: "topic", slug: "rise-slug", lang: "en" });
  await q.shareCard({ kind: "site", card: "front", lang: "en" });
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
    const q = createDatabaseReadQueries({
      db,
      clock: { now: () => now },
      writerOutsideSettings: true,
    });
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
      // Every group of the list, on the rows the sources step wrote.
      groupIds: LAUNCH_GROUPS.map((g) => g.id),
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
    expect(probes.groupIds).toHaveLength(20);
    for (const id of probes.groupIds) expect(await q.source(id)).not.toBeNull();
    sqlite.close();
  });

  test("the list as the step wrote it", async () => {
    const { sqlite } = await seedRun();
    const now = SEED_START + 2 * 60 * 60_000 + 60_000;
    const q = createDatabaseReadQueries({
      db: sqliteDatabase(sqlite),
      clock: { now: () => now },
      writerOutsideSettings: true,
    });
    const list = await q.sources();
    expect(list.groups.map((g) => g.id).sort()).toEqual(LAUNCH_GROUPS.map((g) => g.id).sort());
    for (const g of LAUNCH_GROUPS) {
      const facts = {
        id: g.id,
        name: g.name,
        category: g.category,
        role: g.tier,
        // Every stored text, whether or not the site shows its language yet.
        description: LanguageSchema.options
          .filter((lang) => lang in g.description)
          .map((lang) => ({ lang, text: g.description[lang] })),
      };
      // A group the list gives no members is its one member.
      const memberNames = g.members?.map((m) => m.name) ?? [g.name];
      const listed = list.groups.find((s) => s.id === g.id);
      const detail = await q.source(g.id);
      for (const shown of [listed, detail?.group]) {
        const { id, name, category, role, description, members } = shown ?? {};
        expect({ id, name, category, role, description }).toEqual(facts);
        expect([g.id, members]).toEqual([g.id, memberNames.length]);
      }
      expect([g.id, detail?.memberNames]).toEqual([g.id, memberNames]);
    }
    sqlite.close();
  });
});

describe("the source list", () => {
  const NOW_SEEDED = SEED_START + 2 * 60 * 60_000 + 60_000;
  const layer = (db: Database, now = NOW_SEEDED) =>
    createDatabaseReadQueries({ db, clock: { now: () => now }, writerOutsideSettings: true });
  const names = (items: readonly { groupId: string; groupName: string }[], id: string) =>
    items.filter((e) => e.groupId === id).map((e) => e.groupName);

  test("left the source list: in no list, search or count; its page is off; its echoes keep its name", async () => {
    const { sqlite } = await seedRun();
    const db = sqliteDatabase(sqlite);
    const before = await layer(db).sources();
    const devto = before.groups.find((g) => g.id === "devto");
    expect(devto?.status.state).toBe("reporting");
    const name = devto?.name ?? "";

    await syncSources(
      drizzleOver(db),
      LAUNCH_GROUPS.filter((g) => g.id !== "devto"),
      NOW_SEEDED,
    );
    // Switched off at the desk, and still in the list.
    sqlite.run("UPDATE source_groups SET enabled = 0 WHERE id = 'arxiv'");
    const q = layer(db);
    const list = await q.sources();
    expect(SourceListSchema.parse(list)).toEqual(list);
    expect(list.groups.map((g) => g.id)).not.toContain("devto");
    expect(list.groups.find((g) => g.id === "arxiv")?.status.state).toBe("off");
    expect(list.reporting).toBe(before.reporting - 2);
    expect(list.reporting).toBe(list.groups.filter((g) => g.status.state === "reporting").length);
    const found = await q.search(name);
    expect(found.sources.map((s) => s.id)).not.toContain("devto");
    expect(found.counts.sources).toBe(found.sources.length);

    const detail = await q.source("devto");
    if (detail === null) throw new Error("no page for a group out of the list");
    expect(SourceDetailSchema.parse(detail)).toEqual(detail);
    expect([detail.group.status.state, detail.group.name]).toEqual(["off", name]);
    const shown = names(detail.recentEchoes, "devto");
    expect(shown.length).toBeGreaterThan(0);
    expect(new Set(shown)).toEqual(new Set([name]));
    sqlite.close();
  });

  const ADDED: ListedGroup = {
    id: "added_group",
    name: "Added group",
    tier: "relaying",
    radar: { tier: "diffusion", kind: "community", role: "editorial" },
    category: "forum",
    description: { en: "Added", zh: "新加的", "zh-Hant": "新加的", ja: "追加" },
    countsAsOne: false,
    minIntervalMinutes: 0,
    probeUrl: "https://added.example/feed",
  };
  const RENAMED = "Hacker News, renamed";
  /** `value` with `groupName` set to `name` wherever `groupId` is `id`. */
  const renamed = <T>(value: T, id: string, name: string): T =>
    JSON.parse(JSON.stringify(value), (_k, v) =>
      v && typeof v === "object" && v.groupId === id && "groupName" in v
        ? { ...v, groupName: name }
        : v,
    );

  for (const status of ["running", "failed"] as const) {
    test(`an unfinished run (${status}): the list shows at once, its measurements do not`, async () => {
      const { sqlite, ticks } = await seedRun();
      const db = sqliteDatabase(sqlite);
      const now = NOW_SEEDED + 60 * 60_000;
      const slugs = sqlite
        .query("SELECT slug FROM topics WHERE state <> 'echo'")
        .values()
        .map(([s]) => String(s));
      const earlier = ticks[0]?.slot ?? "";
      const read = async () => {
        const q = layer(db, now);
        return {
          sources: await q.sources(),
          edition: await q.edition(),
          earlier: await q.edition({ slot: earlier }),
          topics: await Promise.all(slugs.map((s) => q.topic(s))),
          dropped: await q.source("lobsters"),
        };
      };
      const before = await read();
      // The topics show the renamed group's echoes: the check can see a stale name.
      expect(JSON.stringify(before.topics)).toContain('"groupId":"hackernews"');

      // Its first step wrote the list; then it scanned, and did not finish.
      const slot = slotId(now, 60);
      sqlite.run("INSERT INTO runs (slot, status, started_at) VALUES (?, ?, ?)", [
        slot,
        status,
        now - 60_000,
      ]);
      const list = [
        ...LAUNCH_GROUPS.filter((g) => g.id !== "lobsters").map((g) =>
          g.id === "hackernews" ? { ...g, name: RENAMED } : g,
        ),
        ADDED,
      ];
      await syncSources(drizzleOver(db), list, now - 50_000);
      for (const g of list) {
        sqlite.run(
          "INSERT INTO scan_results (slot, group_id, ok, item_count) VALUES (?, ?, ?, 0)",
          [slot, g.id, g.id === ADDED.id ? 1 : 0],
        );
      }

      const after = await read();
      const groups = after.sources.groups;
      expect(groups.find((g) => g.id === ADDED.id)?.status.state).toBe("not_scanned");
      expect(groups.find((g) => g.id === "hackernews")?.name).toBe(RENAMED);
      expect(groups.map((g) => g.id)).not.toContain("lobsters");
      expect(after.sources.lastSlot).toBe(before.sources.lastSlot);
      const others = (gs: typeof groups) =>
        gs
          .filter((g) => g.id !== ADDED.id && g.id !== "lobsters")
          .map((g) => ({ ...g, name: g.id === "hackernews" ? RENAMED : g.name }));
      expect(others(groups)).toEqual(others(before.sources.groups));
      expect(after.edition).toEqual(renamed(before.edition, "hackernews", RENAMED));
      expect(after.earlier).toEqual(renamed(before.earlier, "hackernews", RENAMED));
      expect(after.topics).toEqual(renamed(before.topics, "hackernews", RENAMED));

      const dropped = names(after.dropped?.recentEchoes ?? [], "lobsters");
      expect(dropped.length).toBeGreaterThan(0);
      expect(new Set(dropped)).toEqual(new Set(["Lobsters hottest"]));
      sqlite.close();
    });
  }

  test("mail and analytics are off; summaries follow writerOutsideSettings and summarizeProviders", async () => {
    const sqlite = new SQLite(":memory:");
    migrate(sqlite);
    const db = sqliteDatabase(sqlite);
    const meta = async (providers: unknown[], writerOutsideSettings: boolean) => {
      sqlite.run("DELETE FROM settings");
      const json = JSON.stringify({ summarizeProviders: providers });
      sqlite.run("INSERT INTO settings (id, json, updated_at) VALUES (1, ?, 0)", [json]);
      const q = createDatabaseReadQueries({ db, clock: { now: () => NOW }, writerOutsideSettings });
      return q.siteMeta();
    };
    const writer = { name: "writer-a", baseUrl: "https://llm.example/v1", model: "m" };
    const seen = [
      await meta([], false),
      await meta([], true),
      await meta([writer], false),
      await meta([writer], true),
    ];
    expect(seen.map((m) => m.summariesEnabled)).toEqual([false, true, true, true]);
    for (const m of seen) {
      expect(m.mail).toEqual({ enabled: false });
      expect(m.analytics).toEqual({ googleAnalytics: null, umami: null, plausible: null });
    }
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
    const queries = createDatabaseReadQueries({ db, clock, writerOutsideSettings: false });
    expect([(await queries.siteMeta()).lastSlot, await queries.edition()]).toEqual([BOARD, null]);
    const site = createSite(() => queries);
    const slugs = ["rise", "today", "fall", "gone", "again", "draft", "flat"];
    for (const lang of ["", "/zh-hans", "/ja"]) {
      for (const path of ["/", "/waves", ...slugs.map((s) => `/topic/${s}-slug`)]) {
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
describe("the papers of an edition's page on the database", () => {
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
    test(`${name}: the tile's three runs, each opening its own page with that run's heights`, async () => {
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
        writerOutsideSettings: false,
      });
      const site = createSite(() => queries);
      const get = async (path: string) =>
        (await site.fetch(new Request(`http://site.example${path}`))).text();
      const front = await get(`/edition/${runs.at(-1)}`);
      // The newsstand is on no page for now (owner, 2026-12-19): the papers
      // are the mosaic's editions tile, the newest runs other than the page's.
      expect(front).not.toContain('class="Newsstand');
      expect(front).not.toContain("BackIssues");
      const papers = [...front.matchAll(/<a class="Mosaic-paper" href="([^"]+)"/g)].map(
        (m) => m[1] ?? "",
      );
      expect(papers).toEqual(
        runs
          .slice(-4, -1)
          .reverse()
          .map((slot) => `/edition/${slot}`),
      );
      const next = new Date(end + minutes * 60_000).toISOString().slice(0, 16);
      expect(front).toContain(`<time class="NextEdition-time" datetime="${next}:00+00:00">`);
      expect(front).not.toContain('class="Mosaic-all" href="/"');
      for (const href of papers) {
        const page = await get(href);
        // Each page shows its own run's heights: a wave was one lower each run.
        const at = runs.indexOf(href.slice("/edition/".length));
        const heights = [
          ...page.matchAll(/class="Mosaic-(?:sun-)?number"(?: data-new="true")?>(\d+)</g),
        ].map((m) => Number(m[1]));
        expect([href, heights]).toEqual([href, [190, 150, 110, 70].map((base) => base - at)]);
        // The way back is on every page but the latest edition's.
        expect([href, page.includes('class="Mosaic-all" href="/"')]).toEqual([href, true]);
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
        const queries = createDatabaseReadQueries({ db, clock, writerOutsideSettings: false });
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
    const ctx = queryContext({ db, clock: { now: () => NOW }, writerOutsideSettings: false });
    const count = () => db.first<{ n: number }>("SELECT count(*) AS n FROM echoes");
    const before = await count();
    await expect((async () => ctx.db.values(sql`DELETE FROM echoes`))()).rejects.toThrow();
    expect(await count()).toEqual(before);
  });

  test("a request reads the settings, the board and the sources once", async () => {
    const db = open();
    await writeWorld(db);
    const sent: string[] = [];
    const counted =
      (method: "all" | "first" | "values") =>
      (sql: string, ...params: SqlValue[]) => {
        sent.push(sql);
        return db[method](sql, ...params);
      };
    const counting = {
      ...db,
      all: counted("all"),
      first: counted("first"),
      values: counted("values"),
    } as Database;
    const q = createDatabaseReadQueries({
      db: counting,
      clock: { now: () => NOW },
      writerOutsideSettings: false,
    });
    await Promise.all([
      q.siteMeta(),
      q.siteMeta(),
      q.edition(),
      q.wavesFormed(),
      q.sources(),
      q.source("forum_a"),
      q.search("chip"),
    ]);
    await q.topic("rise-slug");
    const reads = (text: string) => sent.filter((s) => s.includes(text)).length;
    expect(reads('from "settings"')).toBe(1);
    expect(reads('select max("slot") from "runs"')).toBe(1);
    for (const table of ["source_groups", "source_facts", "source_texts", "source_members"]) {
      const naming = sent.filter((s) => new RegExp(`\\b${table}\\b`).test(s));
      expect([table, naming.length]).toEqual([table, 1]);
    }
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

describe("siteMeta (#514)", () => {
  test("is read once per layer, however often a request asks for it", async () => {
    const { sqlite } = await seedRun();
    const base = sqliteDatabase(sqlite);
    let statements = 0;
    const counted: Database = {
      ...base,
      all: (s, ...p) => (statements++, base.all(s, ...p)),
      values: (s, ...p) => (statements++, base.values(s, ...p)),
      first: (s, ...p) => (statements++, base.first(s, ...p)),
    };
    const q = createDatabaseReadQueries({
      db: counted,
      clock: { now: () => SEED_START + 2 * 60 * 60_000 },
      writerOutsideSettings: true,
    });
    const first = await q.siteMeta();
    const once = statements;
    expect(once).toBeGreaterThan(0);
    expect(await q.siteMeta()).toBe(first);
    expect(statements).toBe(once);
  });
});

describe("an imported topic (ADR 0029)", () => {
  async function imported() {
    const sqlite = new SQLite(":memory:");
    migrate(sqlite);
    const db = sqliteDatabase(sqlite);
    const { blobs, store } = memoryBlobs();
    const E1 = { id: "2026-11-12-morning", slot: "20261111T2100", at: Date.UTC(2026, 10, 11, 21) };
    const E2 = { id: "2026-11-12-evening", slot: "20261112T0900", at: Date.UTC(2026, 10, 12, 9) };
    const texts = (n: string) => [
      { lang: "zh", title: `旧话题 ${n}`, body: `正文 ${n}` },
      { lang: "en", title: `Old topic ${n}`, body: `Body ${n}` },
    ];
    store.set(
      LEGACY_KEY,
      JSON.stringify({
        source: "pre-1.0",
        editions: [E1, E2],
        topics: [
          {
            key: "own:old",
            slug: "old-旧话题",
            appearances: [
              { edition: E1.id, texts: texts("one"), links: ["https://a.example.test/1"] },
              { edition: E2.id, texts: texts("two"), links: ["https://down.example.test/2"] },
            ],
          },
        ],
      }),
    );
    await legacyImportStep({
      blobs,
      fetch,
      fetchTitle: async (url) =>
        url.includes("down.") ? { ok: false, error: "HTTP 404" } : { ok: true, text: "Page title" },
    }).run({ slot: "20261119T0500", db: drizzleOver(db), now: () => NOW, outputs: new Map() });
    const q = createDatabaseReadQueries({
      db,
      clock: { now: () => NOW },
      writerOutsideSettings: false,
    });
    return { q, sqlite };
  }

  test("its page has its latest old text, its earlier ones and the echoes they cite", async () => {
    const { q } = await imported();
    const lookup = TopicLookupSchema.parse(await q.topic("old-topic-one"));
    expect(lookup.kind).toBe("imported");
    if (lookup.kind !== "imported") return;
    const page = lookup.topic;
    expect(page.importedFrom).toBe("pre-1.0");
    expect(page.headlines).toEqual([
      { lang: "en", text: "Old topic two" },
      { lang: "zh", text: "旧话题 two" },
    ]);
    expect(page.summary.version).toBe(2);
    // The second appearance's only link did not answer: it cites nothing.
    expect(page.summary.evidenceEchoIds).toEqual([]);
    expect(page.earlierVersions.map((v) => v.version)).toEqual([1]);
    expect(page.appearances.map((a) => a.version)).toEqual([1, 2]);
    expect(page.clippings.map((c) => [c.url, c.groupName, c.title.text])).toEqual([
      ["https://a.example.test/1", "Breaker Delta before 1.0", "Page title"],
    ]);
  });

  test("evidence of a discarded summary is never a clipping", async () => {
    const { q, sqlite } = await imported();
    const topic = sqlite.query("SELECT id FROM topics").values()[0]?.[0];
    sqlite.run(
      `INSERT INTO echoes (id, url, group_id, title, first_seen_at, first_slot, topic_id)
       VALUES ('eX', 'https://x.example.test/', 'pre-1.0', 'Hidden', 0, 's', 'tOther')`,
    );
    sqlite.run(
      `INSERT INTO summaries (id, topic_id, version, status, reason, writer, slot, created_at)
       VALUES ('sX', ?, NULL, 'discarded', 'formed', 'pre-1.0', 's', 0)`,
      [String(topic)],
    );
    sqlite.run("INSERT INTO summary_evidence (summary_id, echo_id) VALUES ('sX', 'eX')");
    const lookup = await q.topic("old-topic-one");
    if (lookup?.kind !== "imported") throw new Error("no imported page");
    expect(lookup.topic.clippings.map((c) => c.id)).not.toContain("eX");
  });

  test("the site serves its page with nothing measured, and 301s its old address", async () => {
    const { q } = await imported();
    const site = createSite(() => q);
    const get = (path: string) =>
      site.fetch(new Request(`https://bd.test${path}`, { redirect: "manual" }));
    const page = await get("/topic/old-topic-one");
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain("Imported from Breaker Delta before 1.0");
    expect(html).toContain("It appeared in 2 editions on Nov 12.");
    expect(html).toContain("One page the old texts linked to");
    // No source count, no started-or-later roles (ADR 0029, decision 8).
    // The footer's line about the site speaks of independent sources on
    // every page, so the page's own part is what is read.
    const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
    expect(main).not.toContain("independent source");
    expect(html).not.toContain(en["source.started"]);
    expect(html).not.toContain(en["source.later"]);
    const old = await get(`/topic/${encodeURIComponent("old-旧话题")}`);
    expect([old.status, old.headers.get("location")]).toEqual([301, "/topic/old-topic-one"]);
  });

  test("the archive lists its old editions by day (ADR 0029, item 9)", async () => {
    const { q } = await imported();
    const archive = ArchiveSchema.parse(await q.archive());
    expect(archive.days).toEqual([{ day: "2026-11-12", appearances: 2 }]);
    expect(archive.day).toBe("2026-11-12");
    expect(
      archive.editions.map((e) => [e.slot, e.entries.map((x) => [x.slug, x.version])]),
    ).toEqual([
      ["20261111T2100", [["old-topic-one", 1]]],
      ["20261112T0900", [["old-topic-one", 2]]],
    ]);
    // Each entry is titled as it was in that edition.
    expect(archive.editions[0]?.entries[0]?.headlines).toContainEqual({
      lang: "en",
      text: "Old topic one",
    });
    expect(await q.archive({ day: "2026-11-12" })).toEqual(archive);
    expect(await q.archive({ day: "2026-11-13" })).toBeNull();
  });

  test("with nothing imported there is no archive", async () => {
    const sqlite = new SQLite(":memory:");
    migrate(sqlite);
    const q = createDatabaseReadQueries({
      db: sqliteDatabase(sqlite),
      clock: { now: () => NOW },
      writerOutsideSettings: false,
    });
    expect(await q.archive()).toBeNull();
  });

  test("the site serves the archive, and an old edition's address moves to its day", async () => {
    const { q } = await imported();
    const site = createSite(() => q);
    const get = (path: string) =>
      site.fetch(new Request(`https://bd.test${path}`, { redirect: "manual" }));
    for (const path of ["/archive", "/archive/2026-11-12", "/zh-hans/archive/2026-11-12"]) {
      const res = await get(path);
      expect([path, res.status]).toEqual([path, 200]);
      const html = await res.text();
      expect(html).toContain('href="');
      expect(html).toMatch(/topic\/old-topic-one/);
    }
    const en = await (await get("/archive/2026-11-12")).text();
    expect(en).toContain("Old topic one");
    expect(en).toContain("Old topic two");
    expect(en).toContain("First seen");
    for (const path of ["/archive/2026-11-13", "/archive/not-a-day"]) {
      expect([path, (await get(path)).status]).toEqual([path, 404]);
    }
    const old = await get("/edition/2026-11-12-morning");
    expect([old.status, old.headers.get("location")]).toEqual([301, "/archive/2026-11-12"]);
    // The topic page links to the archive's days it appeared on.
    expect(await (await get("/topic/old-topic-one")).text()).toContain(
      'href="/archive/2026-11-12"',
    );
  });

  test("a missing day inside the archive's span goes on to the nearest one with an edition", () => {
    const days = [
      { day: "2026-11-14", appearances: 1 },
      { day: "2026-11-12", appearances: 2 },
      { day: "2026-11-10", appearances: 1 },
    ];
    // An evening edition published after midnight is filed under the next day.
    expect(nearestDay(days, "2026-11-11")).toBe("2026-11-12");
    expect(nearestDay(days, "2026-11-13")).toBe("2026-11-14");
    expect(nearestDay(days, "2026-11-09")).toBeUndefined();
    expect(nearestDay(days, "2026-11-15")).toBeUndefined();
  });

  test("its old slug, percent-encoded or not, redirects to its own", async () => {
    const { q } = await imported();
    const to = { kind: "redirect", to: "old-topic-one" } as const;
    expect(await q.topic("old-旧话题")).toEqual(to);
    expect(await q.topic(encodeURIComponent("old-旧话题"))).toEqual(to);
    expect(await q.topic("no-such-slug")).toBeNull();
  });
});

describe("a ranking row's category (#655)", () => {
  test("the topic's own key; null for a topic that was given none", async () => {
    const sqlite = new SQLite(":memory:");
    migrate(sqlite);
    const db = sqliteDatabase(sqlite);
    await writeWorld(db, { settings: WORLD_SETTINGS });
    const queries = () =>
      createDatabaseReadQueries({ db, clock: { now: () => NOW }, writerOutsideSettings: false });
    const before = await queries().edition();
    expect(before?.ranking.length).toBeGreaterThan(0);
    expect(before?.ranking.map((r) => r.category)).toEqual(before?.ranking.map(() => null));
    sqlite.run("UPDATE topics SET category = 'security' WHERE slug = 'rise-slug'");
    const after = await queries().edition();
    expect(after?.ranking.map((r) => [r.slug, r.category])).toEqual(
      after?.ranking.map((r) => [r.slug, r.slug === "rise-slug" ? "security" : null]),
    );
    expect(after?.ranking.some((r) => r.category === "security")).toBe(true);
  });
});

describe("a period's report (owner, 2026-12-20)", () => {
  async function world() {
    const sqlite = new SQLite(":memory:");
    migrate(sqlite);
    const db = sqliteDatabase(sqlite);
    await writeWorld(db, { settings: WORLD_SETTINGS });
    const queries = () =>
      createDatabaseReadQueries({ db, clock: { now: () => NOW }, writerOutsideSettings: false });
    return { sqlite, queries };
  }

  test("each wave by its tallest point at the period's runs, tallest first, named as on the board", async () => {
    const { queries } = await world();
    const [edition, daily] = await Promise.all([
      queries().edition(),
      queries().report({ kind: "daily", limit: 50 }),
    ]);
    if (edition === null || daily === null) throw new Error("the world has a report");
    expect(daily.period).toBe(edition.startsAt.slice(0, 10));
    expect(daily.complete).toBe(false);
    expect(daily.later).toBeNull();
    // Every wave up on the board is in the day's report, at no less than its height now.
    const peaks = new Map(daily.waves.map((w) => [w.slug, w.peak]));
    for (const row of edition.ranking) {
      expect([row.slug, (peaks.get(row.slug) ?? -1) >= row.height]).toEqual([row.slug, true]);
    }
    expect(daily.waves.map((w) => w.peak)).toEqual(
      daily.waves.map((w) => w.peak).sort((a, b) => b - a),
    );
    expect(daily.waveCount).toBe(daily.waves.length);
    expect(daily.formedCount).toBe(daily.waves.filter((w) => w.formed).length);
  });

  test("a week is from its Monday, a month from its 1st; the limit cuts the list, not the counts", async () => {
    const { queries } = await world();
    const [weekly, monthly, one] = await Promise.all([
      queries().report({ kind: "weekly" }),
      queries().report({ kind: "monthly" }),
      queries().report({ kind: "monthly", limit: 1 }),
    ]);
    if (weekly === null || monthly === null || one === null) throw new Error("no report");
    expect(new Date(`${weekly.period}T00:00:00Z`).getUTCDay()).toBe(1);
    expect(Date.parse(weekly.to) - Date.parse(weekly.from)).toBe(7 * 86_400_000);
    expect(monthly.from.slice(0, 10)).toBe(`${monthly.period}-01`);
    expect(monthly.waveCount).toBeGreaterThanOrEqual(weekly.waveCount);
    expect(one.waves).toHaveLength(1);
    expect(one.waveCount).toBe(monthly.waveCount);
    expect(one.waves[0]).toEqual(monthly.waves[0] as (typeof monthly.waves)[0]);
  });

  test("a point at an earlier run counts in its own period, which the next one links back to", async () => {
    const { sqlite, queries } = await world();
    const now = await queries().report({ kind: "monthly" });
    const top = now?.waves[0];
    if (now === null || top === undefined) throw new Error("no report");
    const id = (
      sqlite.query("SELECT id FROM topics WHERE slug = ?1").get(top.slug) as { id: string }
    ).id;
    // The same topic stood taller on the 15th of the month before.
    const [year, month] = now.period.split("-").map(Number) as [number, number];
    const before = month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
    const slot = `${before.replace("-", "")}15T0300`;
    sqlite.run(
      `INSERT INTO wave_points (slot, topic_id, state, height, rank, source_count, echo_count)
        VALUES (?1, ?2, 'up', ?3, 1, 3, 5)`,
      [slot, id, top.peak + 40],
    );
    const again = await queries().report({ kind: "monthly" });
    expect(again?.waves[0]?.peak).toBe(top.peak);
    expect(again?.earlier).toBe(before);
    const earlier = await queries().report({ kind: "monthly", period: before });
    expect(earlier?.waves.map((w) => [w.slug, w.peak])).toEqual([[top.slug, top.peak + 40]]);
    expect(earlier?.complete).toBe(true);
    expect(earlier?.later).toBe(now.period);
    expect(earlier?.earlier).toBeNull();
    // A flat point is no wave up: a period with only that has no report.
    sqlite.run("UPDATE wave_points SET state = 'flat' WHERE slot = ?1", [slot]);
    expect(await queries().report({ kind: "monthly", period: before })).toBeNull();
  });

  test("none: a period that is none of its kind, one that has not begun, and before the first run", async () => {
    const { queries } = await world();
    expect(await queries().report({ kind: "weekly", period: "2026-11-17" })).toBeNull();
    expect(await queries().report({ kind: "daily", period: "2026-02-30" })).toBeNull();
    expect(await queries().report({ kind: "monthly", period: "2999-01" })).toBeNull();
    const sqlite = new SQLite(":memory:");
    migrate(sqlite);
    const empty = createDatabaseReadQueries({
      db: sqliteDatabase(sqlite),
      clock: { now: () => NOW },
      writerOutsideSettings: false,
    });
    expect(await empty.report({ kind: "daily" })).toBeNull();
  });
});

describe("news images (ADR 0031)", () => {
  async function world(settings: Record<string, unknown>) {
    const sqlite = new SQLite(":memory:");
    migrate(sqlite);
    const db = sqliteDatabase(sqlite);
    await writeWorld(db, { settings: { ...WORLD_SETTINGS, ...settings } });
    const image = (id: string, url: string) =>
      sqlite.run(
        "UPDATE echoes SET image_url = ?1, image_width = 1200, image_height = 630 WHERE id = ?2",
        [url, id],
      );
    // rise: its story started in press_b (o1, no image); r1 (forum_a) is
    // older than r2 (press_b), but the starting group comes first.
    image("r1", "https://img.example/r1.jpg");
    image("r2", "https://img.example/r2.jpg");
    // today: started in press_b with no image; t2's (forum_a) is the one.
    image("t2", "https://img.example/t2.jpg");
    // fall: hidden at the desk, then shown, then hidden again.
    image("f1", "https://img.example/f1.jpg");
    const hides: [number, number][] = [
      [1, NOW - 3000],
      [0, NOW - 2000],
      [1, NOW - 1000],
    ];
    for (const [hidden, at] of hides) {
      sqlite.run(
        "INSERT INTO image_hides (topic_id, hidden, editor, at) VALUES ('fall', ?1, 'ed', ?2)",
        [hidden, at],
      );
    }
    // again: only an image from a group that is off.
    image("a1", "https://img.example/a1.jpg");
    const queries = createDatabaseReadQueries({
      db,
      clock: { now: () => NOW },
      writerOutsideSettings: false,
    });
    return { queries, sqlite };
  }
  const topicOf = async (q: Awaited<ReturnType<typeof world>>["queries"], slug: string) => {
    const found = await q.topic(slug);
    if (found?.kind !== "topic") throw new Error(`no topic ${slug}`);
    return found.topic;
  };

  test("off: no image anywhere, whatever the rows hold", async () => {
    const { queries } = await world({});
    const edition = await queries.edition();
    expect(edition?.ranking.every((r) => r.image === null)).toBe(true);
    const rise = await topicOf(queries, "rise-slug");
    expect(rise.image).toBeNull();
    expect(rise.clippings.every((c) => c.image === null)).toBe(true);
    expect((await queries.siteMeta()).newsImages).toBe(false);
  });

  test("on: the starting group's image first, then any; hidden and off-group ones are not shown", async () => {
    const { queries } = await world({ newsImages: true, newsImagesOffGroups: ["labs_c"] });
    expect((await queries.siteMeta()).newsImages).toBe(true);
    const edition = await queries.edition();
    const bySlug = new Map(edition?.ranking.map((r) => [r.slug, r.image]));
    expect(bySlug.get("rise-slug")).toEqual({
      url: "https://img.example/r2.jpg",
      host: "press-b.example",
      echoId: "r2",
      echoUrl: "https://press-b.example/r2",
      width: 1200,
      height: 630,
    });
    expect(bySlug.get("today-slug")?.echoId).toBe("t2");
    expect(bySlug.get("fall-slug")).toBeNull();
    expect(bySlug.get("again-slug")).toBeNull();

    const rise = await topicOf(queries, "rise-slug");
    expect(rise.image?.echoId).toBe("r2");
    expect(rise.clippings.filter((c) => c.image !== null).map((c) => c.id)).toEqual(["r1", "r2"]);
    const fall = await topicOf(queries, "fall-slug");
    expect(fall.image).toBeNull();
    expect(fall.clippings.every((c) => c.image === null)).toBe(true);
  });
});

describe("early signals and lead time (issue 677)", () => {
  async function world(settings: Record<string, unknown> = {}) {
    const sqlite = new SQLite(":memory:");
    migrate(sqlite);
    const db = sqliteDatabase(sqlite);
    await writeWorld(db, {
      // v2's early band (#677); radar's is tested under "radar's events".
      settings: {
        ...WORLD_SETTINGS,
        waveAlgorithm: "v2",
        waveThreshold: 3,
        mediaGroups: ["labs_c"],
        ...settings,
      },
    });
    const vote = (topic: string, slot: string, vote: number, score: number, participants = 2) =>
      sqlite.run(
        `INSERT INTO topic_attention (topic_id, slot, vote, participants, content_type,
          significance, novelty, credibility, resonance, actionability, score, provider, model, at)
          VALUES (?1, ?2, ?3, ?4, 'news', 5, 5, 5, 5, 5, ?5, 'p', 'm', 1)`,
        [topic, slot, vote, participants, score],
      );
    const queries = () =>
      createDatabaseReadQueries({ db, clock: { now: () => NOW }, writerOutsideSettings: false });
    return { vote, queries };
  }

  test("a topic not yet a wave whose latest round reached earlyThreshold is shown, unconfirmed", async () => {
    const { vote, queries } = await world();
    // pair: two sources, never formed. Its earlier round passed, its latest
    // one (two votes, mean 71) too.
    vote("pair", "20261119T0300", 1, 50);
    vote("pair", "20261119T0400", 1, 64);
    vote("pair", "20261119T0400", 2, 78);
    const edition = await queries().edition();
    expect(edition?.early).toEqual([
      {
        id: "pair",
        sourceHeadline: { lang: "en", text: "Two sources so far" },
        url: "https://forum-a.example/p1",
        groupName: "Forum A",
        firstSeenAt: expect.any(String),
        sourceCount: 2,
        echoCount: 2,
        score: 71,
        event: null,
      },
    ]);
  });

  test("below the threshold, scored as a wave candidate, formed, stale, after the run, or off: not shown", async () => {
    const below = await world();
    below.vote("pair", "20261119T0400", 1, 69);
    expect((await below.queries().edition())?.early).toEqual([]);

    const candidate = await world();
    candidate.vote("pair", "20261119T0400", 1, 90, 3);
    expect((await candidate.queries().edition())?.early).toEqual([]);

    // rise formed long ago: a wave is never an early signal.
    const formed = await world();
    formed.vote("rise", "20261119T0400", 1, 90);
    expect((await formed.queries().edition())?.early).toEqual([]);

    // pair's last echo is two hours before the board's run.
    const stale = await world({ staleHours: 1 });
    stale.vote("pair", "20261119T0400", 1, 90);
    expect((await stale.queries().edition())?.early).toEqual([]);

    // Scored by the running run: not on the board yet.
    const later = await world();
    later.vote("pair", "20261119T0600", 1, 90);
    expect((await later.queries().edition())?.early).toEqual([]);

    for (const off of [{ earlyThreshold: 0 }, { earlyShown: 0 }]) {
      const w = await world(off);
      w.vote("pair", "20261119T0400", 1, 90);
      expect((await w.queries().edition())?.early).toEqual([]);
    }
  });

  test("a wave's lead time: from its first echo to forming and to the first media echo", async () => {
    const { queries } = await world();
    const found = await queries().topic("rise-slug");
    if (found?.kind !== "topic") throw new Error("no rise");
    // First echo o1 at Nov 11 00:00, formed Nov 12 09:00, labs_c's r3 at Nov 19 01:30.
    expect(found.topic.leadTime).toEqual({ toWave: 33 * 60, toMedia: (8 * 24 + 1) * 60 + 30 });
    const today = await queries().topic("today-slug");
    if (today?.kind !== "topic") throw new Error("no today");
    // t1 at 01:10, formed 02:00; labs_c's t3 at 02:02.
    expect(today.topic.leadTime).toEqual({ toWave: 50, toMedia: 52 });
  });
});

describe("radar's events (ADR 0038, section 7)", () => {
  async function world(settings: Record<string, unknown> = {}) {
    const sqlite = new SQLite(":memory:");
    migrate(sqlite);
    const db = sqliteDatabase(sqlite);
    await writeWorld(db, { settings: { ...WORLD_SETTINGS, waveThreshold: 3, ...settings } });
    const point = (
      topic: string,
      slot: string,
      state: string,
      early: number,
      o: {
        lead?: number | null;
        toWave?: number | null;
        rising?: 0 | 1;
        participants?: number;
      } = {},
    ) =>
      sqlite.run(
        `INSERT INTO event_points (slot, topic_id, state, early, heat, peak_heat, wave_at,
          first_seen_at, lead_hours, to_wave_hours, momentum, rising, participants, revision)
          VALUES (?1, ?2, ?3, ?4, 12.5, 12.5, NULL, 0, ?5, ?6, 0, ?7, ?8, 1)`,
        [
          slot,
          topic,
          state,
          early,
          o.lead ?? null,
          o.toWave ?? null,
          o.rising ?? 0,
          o.participants ?? 2,
        ],
      );
    const vote = (topic: string, slot: string, score: number) =>
      sqlite.run(
        `INSERT INTO topic_attention (topic_id, slot, vote, participants, content_type,
          significance, novelty, credibility, resonance, actionability, score, provider, model, at)
          VALUES (?1, ?2, 1, 2, 'news', 5, 5, 5, 5, 5, ?3, 'p', 'm', 1)`,
        [topic, slot, score],
      );
    const queries = () =>
      createDatabaseReadQueries({ db, clock: { now: () => NOW }, writerOutsideSettings: false });
    return { point, vote, queries };
  }

  test("in shadow mode (waveAlgorithm v2) a reader sees no radar result", async () => {
    const { point, queries } = await world({ waveAlgorithm: "v2" });
    const board = (await queries().edition())?.slot ?? "";
    point("rise", board, "wave", 80, { toWave: 33 });
    point("pair", board, "resonance", 60);
    const edition = await queries().edition();
    expect(edition?.ranking.map((r) => r.event)).toEqual(edition?.ranking.map(() => null));
    expect(edition?.early).toEqual([]);
    const found = await queries().topic("rise-slug");
    expect(found?.kind === "topic" && found.topic.event).toBeNull();
  });

  test("with waveAlgorithm radar: a wave's facts as of the run, and the resonance band", async () => {
    const { point, vote, queries } = await world({ waveAlgorithm: "radar" });
    const board = (await queries().edition())?.slot ?? "";
    point("rise", "20261118T0000", "resonance", 50);
    point("rise", board, "wave", 80, { lead: 12.5, toWave: 33, rising: 1, participants: 4 });
    // After the run: not on the board yet.
    point("rise", "20261119T0600", "ebb", 10);
    point("pair", board, "resonance", 60);
    point("today", "20261118T0000", "resonance", 90);
    vote("pair", board, 72);
    const edition = await queries().edition();
    const rise = edition?.ranking.find((r) => r.slug === "rise-slug");
    expect(rise?.event).toEqual({
      state: "wave",
      early: 80,
      heat: 12.5,
      leadHours: 12.5,
      toWaveHours: 33,
      rising: true,
    });
    // Resonances by early score: today (90, no round: score 0), then pair (60).
    expect(edition?.early.map((e) => [e.id, e.score, e.event?.state, e.event?.early])).toEqual([
      ["today", 0, "resonance", 90],
      ["pair", 72, "resonance", 60],
    ]);
    const found = await queries().topic("rise-slug");
    expect(found?.kind === "topic" && found.topic.event?.state).toBe("wave");
    // The page's lead times are radar's: 33 hours to the wave, 12.5 to mainstream news.
    expect(found?.kind === "topic" && found.topic.leadTime).toEqual({
      toWave: 33 * 60,
      toMedia: 750,
    });
  });

  test("the resonance band keeps earlyShown", async () => {
    const { point, queries } = await world({ waveAlgorithm: "radar", earlyShown: 1 });
    const board = (await queries().edition())?.slot ?? "";
    point("pair", board, "resonance", 60);
    point("today", board, "resonance", 90);
    expect((await queries().edition())?.early.map((e) => e.id)).toEqual(["today"]);
  });
});
