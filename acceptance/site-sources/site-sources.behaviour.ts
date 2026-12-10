/**
 * Acceptance behaviour for the site's source facts read from the database
 * (ADR 0021, section 4), written against the ADR's contract, not against the
 * writer's code. Not named `*.test.ts`, so `bun test` from the root does not
 * pick it up; the numbered checks run it by path, one describe each.
 *
 * The query layer is made as the ADR's `QueryDeps` says:
 * `createDatabaseReadQueries({ db, clock, writerOutsideSettings })`.
 * The source rows are written by the pipeline (`seedRun`, `syncSources`) or,
 * on an empty database, by plain INSERTs.
 */
import type { Database as SQLite } from "bun:sqlite";
import { afterAll, describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { syncSources } from "../../apps/pipeline/src/core/sources.ts";
import { migrate } from "../../apps/pipeline/src/local/migrate.ts";
import { SEED_START, seedRun } from "../../apps/pipeline/src/local/seed.ts";
import { LAUNCH_GROUPS, type ListedGroup } from "../../apps/pipeline/src/sources/launch-groups.ts";
import { createDatabaseReadQueries } from "../../apps/web/src/queries/index.ts";
import { queryChecks } from "../../apps/web/test/checks.ts";
import {
  SearchResultSchema,
  SourceDetailSchema,
  SourceListSchema,
} from "../../packages/contracts/src/read.ts";
import { sqliteDatabase } from "../../packages/db/src/bun/index.ts";
import { d1Database } from "../../packages/db/src/d1/index.ts";
import { drizzleOver } from "../../packages/db/src/index.ts";
import { readContractChecks } from "../../packages/fixtures/src/contract.ts";
import type { Database, SqlValue } from "../../packages/ports/src/index.ts";

// biome-ignore lint/suspicious/noExplicitAny: the layer's deps change shape in this request
type AnyQueries = any;

/** The layer as ADR 0021 section 4 makes it: no `site`, `writerOutsideSettings` an input. */
function layer(db: Database, now: number, writerOutsideSettings = false): AnyQueries {
  const make = createDatabaseReadQueries as unknown as (deps: unknown) => AnyQueries;
  return make({ db, clock: { now: () => now }, writerOutsideSettings });
}

/** After the three seeded runs. */
const SEEDED_NOW = SEED_START + 2 * 60 * 60_000 + 60_000;
const ids = (sqlite: SQLite, text: string) =>
  sqlite
    .query(text)
    .values()
    .map(([v]) => String(v));

/** The value with `groupName` set to `name` wherever `groupId` is `id`. */
function renamed<T>(value: T, id: string, name: string): T {
  return JSON.parse(JSON.stringify(value), (_k, v) =>
    v && typeof v === "object" && !Array.isArray(v) && v.groupId === id && "groupName" in v
      ? { ...v, groupName: name }
      : v,
  );
}

// biome-ignore lint/suspicious/noExplicitAny: contract values read loosely
type Item = any;
/** Every echo item in an `echoes()` answer. */
const echoItems = (e: Item): Item[] => [...(e.single?.items ?? []), ...(e.inWave?.items ?? [])];

// ------------------------------------------------------- left the source list

describe("left the source list", () => {
  test("a delisted group is in no list or count; source(id) answers off; its echoes keep its name; a group off at the desk is off", async () => {
    const { sqlite } = await seedRun();
    const db = sqliteDatabase(sqlite);
    const before = layer(db, SEEDED_NOW);
    const was = await before.sources();
    expect(was.groups.map((g: Item) => g.id)).toContain("devto");
    expect((await before.search("DEV.to")).sources.map((s: Item) => s.id)).toContain("devto");

    // The pipeline drops it from the list; the desk switches another off.
    await syncSources(
      drizzleOver(db),
      LAUNCH_GROUPS.filter((g) => g.id !== "devto"),
      SEEDED_NOW,
    );
    expect(
      ids(sqlite, "SELECT delisted_at FROM source_facts WHERE group_id = 'devto'")[0],
    ).not.toBe("null");
    sqlite.run("UPDATE source_groups SET enabled = 0 WHERE id = 'arxiv'");

    const q = layer(db, SEEDED_NOW);
    const list = SourceListSchema.parse(await q.sources());
    const listed = list.groups.map((g) => g.id);
    expect(listed).not.toContain("devto");
    expect(listed).toHaveLength(19);
    expect(list.groups.find((g) => g.id === "arxiv")?.status.state).toBe("off");
    expect(list.reporting).toBe(list.groups.filter((g) => g.status.state === "reporting").length);
    expect(list.reporting).toBe(18);

    const found = SearchResultSchema.parse(await q.search("DEV.to"));
    expect(found.sources.map((s) => s.id)).not.toContain("devto");
    expect(found.counts.sources).toBe(found.sources.length);

    const detail = await q.source("devto");
    expect(detail).not.toBeNull();
    expect(SourceDetailSchema.parse(detail)).toEqual(detail);
    expect(detail.group.status.state).toBe("off");
    expect(detail.group.name).toBe("DEV.to top posts");

    const edition = await q.edition();
    const shown = [
      ...echoItems(await q.echoes()),
      ...(edition?.classifieds.items ?? []),
      ...detail.recentEchoes,
    ].filter((e: Item) => e.groupId === "devto");
    expect(shown.length).toBeGreaterThan(0);
    for (const e of shown) expect(e.groupName).toBe("DEV.to top posts");
    sqlite.close();
  });
});

// --------------------------------------------- what is a source (bun:sqlite and D1)

const MIGRATIONS = join(import.meta.dir, "..", "..", "packages", "db", "migrations");
function statements(text: string): string[] {
  return text
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

async function sourceRules(db: Database): Promise<void> {
  const NOW = Date.UTC(2026, 10, 20, 3);
  await db.run(
    "INSERT INTO settings (id, json, updated_at) VALUES (1, ?, 0)",
    JSON.stringify({ languages: ["en"] }),
  );
  const empty = await layer(db, NOW).sources();
  expect(SourceListSchema.parse(empty)).toEqual(empty);
  expect(empty.groups).toEqual([]);
  expect(empty.reporting).toBe(0);

  const rows: [string, SqlValue[]][] = [
    ["INSERT INTO source_groups (id, name, layer) VALUES (?, ?, ?)", ["bare", "Bare row", 1]],
    ["INSERT INTO source_groups (id, name, layer) VALUES (?, ?, ?)", ["verify3", "Layer three", 3]],
    ["INSERT INTO source_groups (id, name, layer) VALUES (?, ?, ?)", ["ok_two", "Two of us", 2]],
    ["INSERT INTO source_groups (id, name, layer) VALUES (?, ?, ?)", ["ja_only", "Ja only", 1]],
    ["INSERT INTO source_facts (group_id, category) VALUES (?, ?)", ["verify3", "forum"]],
    ["INSERT INTO source_facts (group_id, category) VALUES (?, ?)", ["ok_two", "press"]],
    ["INSERT INTO source_facts (group_id, category) VALUES (?, ?)", ["ja_only", "papers"]],
    [
      "INSERT INTO source_texts (group_id, lang, description) VALUES (?, ?, ?)",
      ["verify3", "en", "Checks only"],
    ],
    [
      "INSERT INTO source_texts (group_id, lang, description) VALUES (?, ?, ?)",
      ["ok_two", "en", "Three members"],
    ],
    [
      "INSERT INTO source_texts (group_id, lang, description) VALUES (?, ?, ?)",
      ["ja_only", "ja", "日本語だけ"],
    ],
    [
      "INSERT INTO source_members (group_id, position, name) VALUES (?, ?, ?)",
      ["ok_two", 2, "M three"],
    ],
    [
      "INSERT INTO source_members (group_id, position, name) VALUES (?, ?, ?)",
      ["ok_two", 0, "M one"],
    ],
    [
      "INSERT INTO source_members (group_id, position, name) VALUES (?, ?, ?)",
      ["ok_two", 1, "M two"],
    ],
    [
      "INSERT INTO source_members (group_id, position, name) VALUES (?, ?, ?)",
      ["ja_only", 0, "Only"],
    ],
  ];
  for (const [text, params] of rows) await db.run(text, ...params);

  const q = layer(db, NOW);
  const list = SourceListSchema.parse(await q.sources());
  expect(list.groups.map((g) => g.id)).toEqual(["ja_only", "ok_two"]);
  expect(await q.source("bare")).toBeNull();
  expect(await q.source("verify3")).toBeNull();

  const ja = list.groups.find((g) => g.id === "ja_only");
  expect(ja?.description).toEqual([{ lang: "ja", text: "日本語だけ" }]);
  const two = await q.source("ok_two");
  expect(SourceDetailSchema.parse(two)).toEqual(two);
  expect(two.memberNames).toEqual(["M one", "M two", "M three"]);
  expect(two.group.members).toBe(3);
  const one = await q.source("ja_only");
  expect(one.group.members).toBe(one.memberNames.length);
  expect(one.memberNames).toEqual(["Only"]);
  expect(one.group.description).toEqual([{ lang: "ja", text: "日本語だけ" }]);
}

describe("what is a source", () => {
  let mf: Miniflare | null = null;
  const count = queryChecks(async () => {
    throw new Error("only counted");
  }).length;
  const bindings = Array.from({ length: count + 10 }, (_, i) => `D${i}`);
  let next = 0;
  const openD1 = async (): Promise<Database> => {
    mf ??= new Miniflare(
      convertV4MiniflareOptions({
        modules: true,
        script: "export default { fetch() { return new Response('ok'); } };",
        compatibilityDate: "2026-11-01",
        d1Databases: bindings,
      }),
    );
    const d1 = await mf.getD1Database(bindings[next++] ?? "none");
    for (const file of readdirSync(MIGRATIONS)
      .filter((f) => f.endsWith(".sql"))
      .sort()) {
      for (const s of statements(readFileSync(join(MIGRATIONS, file), "utf8"))) {
        await d1.prepare(s).run();
      }
    }
    return d1Database(d1);
  };
  afterAll(async () => {
    await mf?.dispose();
  });

  test("on bun:sqlite: no facts or layer 3 is no source; empty tables, any-language description, members", async () => {
    const { Database: SQLiteDb } = await import("bun:sqlite");
    const sqlite = new SQLiteDb(":memory:");
    migrate(sqlite);
    await sourceRules(sqliteDatabase(sqlite));
    sqlite.close();
  });

  test("on D1: no facts or layer 3 is no source; empty tables, any-language description, members", async () => {
    await sourceRules(await openD1());
  }, 60_000);

  test("on D1: every check of apps/web/test/checks.ts passes", async () => {
    const failed: string[] = [];
    const checks = queryChecks(openD1);
    for (const check of checks) {
      try {
        await check.run();
      } catch (err) {
        failed.push(`${check.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    expect(failed).toEqual([]);
  }, 300_000);
});

// ------------------------------------------------------- the sources once

describe("the sources once", () => {
  test("one context: at most one statement names each source table", async () => {
    const { sqlite } = await seedRun();
    const db = sqliteDatabase(sqlite);
    const sent: string[] = [];
    const counting: Database = {
      ...db,
      all(text: string, ...params: SqlValue[]) {
        sent.push(text);
        return db.all(text, ...params);
      },
      first(text: string, ...params: SqlValue[]) {
        sent.push(text);
        return db.first(text, ...params);
      },
      values(text: string, ...params: SqlValue[]) {
        sent.push(text);
        return db.values(text, ...params);
      },
    } as Database;
    const q = layer(counting, SEEDED_NOW);
    const [, edition] = await Promise.all([
      q.siteMeta(),
      q.edition(),
      q.changes(),
      q.echoes(),
      q.sources(),
      q.source("hackernews"),
      q.search("Hacker"),
    ]);
    const slug = edition?.ranking[0]?.slug;
    expect(slug).toBeDefined();
    const page = await q.topic(slug);
    expect(page?.kind).toBe("topic");
    expect(sent.length).toBeGreaterThan(10);
    const naming = (table: string) =>
      sent.filter((s) => new RegExp(`\\b${table}\\b`).test(s)).length;
    const tables = ["source_groups", "source_facts", "source_texts", "source_members"];
    const over = tables.map((t) => [t, naming(t)]).filter(([, n]) => Number(n) > 1);
    expect(over).toEqual([]);
    expect(naming("source_groups")).toBe(1);
    sqlite.close();
  });
});

// ------------------------------------------------------- an unfinished run

const ADDED: ListedGroup = {
  id: "added_group",
  name: "Added group",
  tier: "relaying",
  category: "forum",
  description: { en: "An added group", zh: "新加的", ja: "追加のグループ" },
  countsAsOne: false,
  minIntervalMinutes: 0,
  probeUrl: "https://added.example/feed",
};
const NEW_NAME = "Hacker News, renamed";

for (const status of ["running", "failed"] as const) {
  describe("an unfinished run", () => {
    test(`${status}: the list shows at once, the measurements stay the last finished run's`, async () => {
      const { sqlite } = await seedRun();
      const db = sqliteDatabase(sqlite);
      const now = Date.UTC(2026, 10, 20, 8, 10);
      const slugs = ids(sqlite, "SELECT slug FROM topics WHERE state <> 'echo'");
      const earlier = "20261120T0500";

      const read = async () => {
        const q = layer(db, now);
        const topics: Item[] = [];
        for (const slug of slugs) topics.push(await q.topic(slug));
        return {
          sources: await q.sources(),
          edition: await q.edition(),
          earlier: await q.edition({ slot: earlier }),
          echoes: await q.echoes(),
          topics,
          dropped: await q.source("lobsters"),
        };
      };
      const before = await read();
      expect(before.edition.classifieds.items.map((e: Item) => e.groupId)).toContain("hackernews");
      expect(before.earlier.classifieds.items.map((e: Item) => e.groupId)).toContain("hackernews");

      // A run that has not finished: its first step synced the list, then it
      // scanned (every old group missed, the new one answered).
      const slot = "20261120T0800";
      sqlite.run("INSERT INTO runs (slot, status, started_at) VALUES (?, ?, ?)", [
        slot,
        status,
        now - 60_000,
      ]);
      const list = [
        ...LAUNCH_GROUPS.filter((g) => g.id !== "lobsters").map((g) =>
          g.id === "hackernews" ? { ...g, name: NEW_NAME } : g,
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
      const groups = after.sources.groups as Item[];
      const added = groups.find((g) => g.id === ADDED.id);
      expect(added?.status.state).toBe("not_scanned");
      expect(groups.map((g) => g.id)).not.toContain("lobsters");
      expect(groups.find((g) => g.id === "hackernews")?.name).toBe(NEW_NAME);
      expect(after.sources.lastSlot).toBe(before.sources.lastSlot);
      const stripName = (g: Item) => ({ ...g, name: g.id === "hackernews" ? "" : g.name });
      expect(groups.filter((g) => g.id !== ADDED.id).map(stripName)).toEqual(
        (before.sources.groups as Item[]).filter((g) => g.id !== "lobsters").map(stripName),
      );
      const droppedWasReporting = (before.sources.groups as Item[]).some(
        (g) => g.id === "lobsters" && g.status.state === "reporting",
      );
      expect(after.sources.reporting).toBe(
        before.sources.reporting - (droppedWasReporting ? 1 : 0),
      );

      expect(after.edition).toEqual(renamed(before.edition, "hackernews", NEW_NAME));
      expect(after.earlier).toEqual(renamed(before.earlier, "hackernews", NEW_NAME));
      expect(after.echoes).toEqual(renamed(before.echoes, "hackernews", NEW_NAME));
      expect(after.topics).toEqual(renamed(before.topics, "hackernews", NEW_NAME));
      expect(
        after.edition.classifieds.items.filter((e: Item) => e.groupId === "hackernews").length,
      ).toBeGreaterThan(0);

      expect(after.dropped).not.toBeNull();
      const droppedEchoes = [
        ...echoItems(after.echoes),
        ...after.dropped.recentEchoes,
        ...after.topics.flatMap((t: Item) => t?.topic?.clippings ?? []),
      ].filter((e: Item) => e.groupId === "lobsters");
      expect(droppedEchoes.length).toBeGreaterThan(0);
      for (const e of droppedEchoes) expect(e.groupName).toBe("Lobsters hottest");
      sqlite.close();
    });
  });
}

// ------------------------------------------------------- a database the pipeline wrote

describe("a database the pipeline wrote", () => {
  test("every contract check passes with the 20 ids of LAUNCH_GROUPS", async () => {
    const { sqlite, ticks } = await seedRun();
    const db = sqliteDatabase(sqlite);
    const q = layer(db, SEEDED_NOW, true);
    const slugs = ids(sqlite, "SELECT slug FROM topics WHERE state <> 'echo'");
    const groupIds = LAUNCH_GROUPS.map((g) => g.id);
    expect(groupIds).toHaveLength(20);
    const probes = {
      editionDays: 7,
      slots: ticks.map((t) => t.slot),
      days: ["2026-11-20"],
      slugs,
      groupIds,
      queries: ["a", "fixture"],
      shareCards: [],
    };
    for (const check of readContractChecks(q, probes)) {
      const value = await check.run();
      expect(check.schema.parse(value)).toEqual(value);
    }
    for (const id of groupIds) expect(await q.source(id)).not.toBeNull();
    sqlite.close();
  });

  test("the list as the step wrote it", async () => {
    const { sqlite } = await seedRun();
    const q = layer(sqliteDatabase(sqlite), SEEDED_NOW, true);
    const list = await q.sources();
    const byId = new Map((list.groups as Item[]).map((g) => [g.id, g]));
    expect([...byId.keys()].sort()).toEqual(LAUNCH_GROUPS.map((g) => g.id).sort());
    for (const g of LAUNCH_GROUPS) {
      const names = g.members ? g.members.map((m) => m.name) : [g.name];
      const description = (["en", "zh", "ja"] as const).map((lang) => ({
        lang,
        text: g.description[lang],
      }));
      const want = { name: g.name, category: g.category, role: g.tier, description };
      const shown = byId.get(g.id);
      expect({ id: g.id, ...pick(shown) }).toEqual({ id: g.id, ...want });
      expect(shown.members).toBe(names.length);
      const detail = await q.source(g.id);
      expect({ id: g.id, ...pick(detail.group) }).toEqual({ id: g.id, ...want });
      expect({ id: g.id, memberNames: detail.memberNames }).toEqual({
        id: g.id,
        memberNames: names,
      });
      expect(detail.group.members).toBe(names.length);
    }
    sqlite.close();
  });
});

const pick = (g: Item) => ({
  name: g?.name,
  category: g?.category,
  role: g?.role,
  description: g?.description,
});

// ------------------------------------------------------- mail and analytics

describe("mail and analytics", () => {
  test("off in siteMeta; summariesEnabled follows writerOutsideSettings and summarizeProviders", async () => {
    const { sqlite } = await seedRun();
    const db = sqliteDatabase(sqlite);
    const setProviders = (providers: unknown[]) =>
      sqlite.run("UPDATE settings SET json = json_set(json, '$.summarizeProviders', json(?))", [
        JSON.stringify(providers),
      ]);
    setProviders([]);
    const seen: Item[] = [];
    for (const outside of [false, true]) seen.push(await layer(db, SEEDED_NOW, outside).siteMeta());
    setProviders([{ name: "writer-a", baseUrl: "https://llm.example/v1", model: "m" }]);
    for (const outside of [false, true]) seen.push(await layer(db, SEEDED_NOW, outside).siteMeta());
    expect(seen.map((m) => m.summariesEnabled)).toEqual([false, true, true, true]);
    for (const m of seen) {
      expect(m.mail).toEqual({ enabled: false });
      expect(m.analytics).toEqual({ googleAnalytics: false, umami: false, plausible: false });
    }
    sqlite.close();
  });
});
