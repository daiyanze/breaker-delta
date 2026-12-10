/**
 * The sources step (ADR 0021, section 3, #325): `syncSources` writes the
 * source list into the four source tables, and the step that wraps it is the
 * first of a run. Every case runs twice: with the real list on bun:sqlite,
 * and with a list of 60 groups over `d1Limited` (at most 100 bound values in
 * one statement, as D1).
 *
 * The real list goes into a database the real migrations made, so a list
 * entry that a CHECK refuses (a category) fails `bun run check`, not a run.
 */
import { describe, expect, test } from "bun:test";
import { drizzleOver } from "@bd/db";
import type { Database } from "@bd/ports";
import { runSlot } from "../src/core/runner.ts";
import { type SourcesOutput, sourcesStep, syncSources } from "../src/core/sources.ts";
import { buildSteps } from "../src/core/steps.ts";
import { LAUNCH_GROUPS, type ListedGroup } from "../src/sources/launch-groups.ts";
import { d1Limited, memoryBlobs, migratedDatabase, NOW, SLOT } from "./helpers.ts";

const HOUR = 3_600_000;
const SOURCE_TABLES = ["source_groups", "source_facts", "source_texts", "source_members"];

/** The real list three times over, with new ids: 60 groups. */
const SIXTY_GROUPS: ListedGroup[] = ["a", "b", "c"].flatMap((suffix) =>
  LAUNCH_GROUPS.map((g) => ({ ...g, id: `${g.id}_${suffix}`, name: `${g.name} (${suffix})` })),
);

function copy(list: readonly ListedGroup[]): ListedGroup[] {
  return structuredClone(list) as ListedGroup[];
}

/**
 * A migrated database whose port counts writes, and a log of every row the
 * source tables see inserted, updated or deleted (temporary triggers).
 */
function world(limited: boolean) {
  const { sqlite, db: raw } = migratedDatabase();
  const inner = limited ? d1Limited(raw) : raw;
  const sent = { run: 0, batch: 0 };
  const port: Database = {
    ...inner,
    run: (sql, ...params) => {
      sent.run++;
      return inner.run(sql, ...params);
    },
    batch: (statements) => {
      sent.batch++;
      return inner.batch(statements);
    },
  };
  const db = drizzleOver(port);
  sqlite.exec("CREATE TEMP TABLE touched (tbl TEXT NOT NULL, op TEXT NOT NULL, row TEXT)");
  const key: Record<string, (r: string) => string> = {
    source_groups: (r) => `${r}.id`,
    source_facts: (r) => `${r}.group_id`,
    source_texts: (r) => `${r}.group_id || ':' || ${r}.lang`,
    source_members: (r) => `${r}.group_id || ':' || ${r}.position`,
  };
  for (const table of SOURCE_TABLES) {
    for (const [op, r] of [
      ["INSERT", "NEW"],
      ["UPDATE", "NEW"],
      ["DELETE", "OLD"],
    ]) {
      sqlite.exec(`CREATE TEMP TRIGGER touched_${table}_${op} AFTER ${op} ON main.${table}
        BEGIN INSERT INTO touched VALUES ('${table}', '${op}', ${key[table]?.(r as string)}); END`);
    }
  }
  const all = <T>(sql: string, ...params: (string | number)[]) =>
    sqlite.query(sql).all(...params) as T[];
  return {
    sqlite,
    db,
    sent,
    all,
    touched: () => all<{ tbl: string; op: string; row: string }>("SELECT * FROM touched"),
    forget: () => {
      sqlite.exec("DELETE FROM touched");
      sent.run = 0;
      sent.batch = 0;
    },
    tables: () => SOURCE_TABLES.map((t) => all(`SELECT * FROM ${t} ORDER BY 1, 2`)),
    /** The sources step of one run, as the runner calls it. */
    run: (groups: readonly ListedGroup[], now: number) =>
      sourcesStep({ groups }).run({
        slot: SLOT,
        db,
        now: () => now,
        outputs: new Map(),
      }) as Promise<SourcesOutput>,
  };
}

for (const [label, limited, list] of [
  ["the launch list on bun:sqlite", false, LAUNCH_GROUPS],
  ["60 groups over d1Limited", true, SIXTY_GROUPS],
] as const) {
  describe(label, () => {
    test("before any run, writes every group, its facts, texts and members", async () => {
      const t = world(limited);
      const out = await syncSources(t.db, list, NOW);
      expect(t.all("SELECT * FROM runs")).toEqual([]);
      expect(out).toEqual({ listed: list.length, written: list.map((g) => g.id), delisted: [] });
      const groups = t.all<Record<string, unknown>>(
        "SELECT id, name, layer, enabled, min_interval_minutes AS interval FROM source_groups",
      );
      expect(groups).toHaveLength(list.length);
      for (const g of list) {
        expect(groups.find((r) => r.id === g.id)).toEqual({
          id: g.id,
          name: g.name,
          layer: g.tier === "first_hand" ? 1 : 2,
          enabled: 1,
          interval: g.minIntervalMinutes,
        });
        expect(
          t.all("SELECT category, delisted_at FROM source_facts WHERE group_id = ?", g.id),
        ).toEqual([{ category: g.category, delisted_at: null }]);
        const texts = t.all<{ lang: string; description: string }>(
          "SELECT lang, description FROM source_texts WHERE group_id = ?",
          g.id,
        );
        expect(Object.fromEntries(texts.map((r) => [r.lang, r.description]))).toEqual({
          ...g.description,
        });
        expect(
          t
            .all<{ name: string }>(
              "SELECT name FROM source_members WHERE group_id = ? ORDER BY position",
              g.id,
            )
            .map((r) => r.name),
        ).toEqual(g.members?.map((m) => m.name) ?? []);
      }
    });

    test("the first run after syncSources writes nothing, and enabled 0 set in between stays", async () => {
      const t = world(limited);
      await syncSources(t.db, list, NOW);
      const id = list[1]?.id ?? "";
      t.sqlite.query("UPDATE source_groups SET enabled = 0 WHERE id = ?").run(id);
      t.forget();
      const out = await t.run(list, NOW + HOUR);
      expect(out).toEqual({ listed: list.length, written: [], delisted: [] });
      expect(t.touched()).toEqual([]);
      expect(t.sent).toEqual({ run: 0, batch: 0 });
      expect(t.all("SELECT enabled FROM source_groups WHERE id = ?", id)).toEqual([{ enabled: 0 }]);
    });

    test("two syncSources at once on an empty database both succeed and leave each row once", async () => {
      const t = world(limited);
      const once = t.tables();
      const results = await Promise.allSettled([
        syncSources(t.db, list, NOW),
        syncSources(t.db, list, NOW),
      ]);
      expect(results.map((r) => r.status)).toEqual(["fulfilled", "fulfilled"]);
      expect(once.every((rows) => rows.length === 0)).toBe(true);
      const alone = world(limited);
      await syncSources(alone.db, list, NOW);
      expect(t.tables()).toEqual(alone.tables());
    });

    test("a second run sends no run and no batch to the port", async () => {
      const t = world(limited);
      await t.run(list, NOW);
      t.forget();
      await t.run(list, NOW + HOUR);
      expect(t.sent).toEqual({ run: 0, batch: 0 });
      expect(t.touched()).toEqual([]);
    });

    test("a changed name, text, member or category writes that row and nothing else", async () => {
      const t = world(limited);
      await t.run(list, NOW);
      const next = copy(list);
      const plain = next.find((g) => !g.members) as ListedGroup;
      const texted = next.find((g) => g !== plain && !g.members) as ListedGroup;
      const bundle = next.find((g) => (g.members?.length ?? 0) > 2) as ListedGroup;
      const recat = next.find((g) => g !== plain && g !== texted && g !== bundle) as ListedGroup;
      plain.name = "A renamed group";
      texted.description = { ...texted.description, ja: "新しい説明" };
      bundle.members = (bundle.members ?? []).map((m, i) =>
        i === 2 ? { ...m, name: "Renamed" } : m,
      );
      recat.category = recat.category === "forum" ? "press" : "forum";
      t.forget();
      const out = await t.run(next, NOW + HOUR);
      expect(t.touched().sort((a, b) => a.tbl.localeCompare(b.tbl))).toEqual([
        { tbl: "source_facts", op: "UPDATE", row: recat.id },
        { tbl: "source_groups", op: "UPDATE", row: plain.id },
        { tbl: "source_members", op: "UPDATE", row: `${bundle.id}:2` },
        { tbl: "source_texts", op: "UPDATE", row: `${texted.id}:ja` },
      ]);
      expect([...out.written].sort()).toEqual([plain.id, texted.id, bundle.id, recat.id].sort());
      expect(t.sent).toEqual({ run: 0, batch: 1 });
    });

    test("a member or a language the list drops is deleted, and only that row", async () => {
      const t = world(limited);
      await t.run(list, NOW);
      const next = copy(list);
      const bundle = next.find((g) => (g.members?.length ?? 0) > 1) as ListedGroup;
      const last = (bundle.members?.length ?? 0) - 1;
      bundle.members = (bundle.members ?? []).slice(0, last);
      t.sqlite
        .query("INSERT INTO source_texts (group_id, lang, description) VALUES (?, 'fr', 'x')")
        .run(bundle.id);
      t.forget();
      await t.run(next, NOW + HOUR);
      expect(t.touched().sort((a, b) => a.tbl.localeCompare(b.tbl))).toEqual([
        { tbl: "source_members", op: "DELETE", row: `${bundle.id}:${last}` },
        { tbl: "source_texts", op: "DELETE", row: `${bundle.id}:fr` },
      ]);
    });

    test("enabled 0 and another interval set at the desk stay after a run that renames the group", async () => {
      const t = world(limited);
      await t.run(list, NOW);
      const id = list[0]?.id ?? "";
      t.sqlite
        .query("UPDATE source_groups SET enabled = 0, min_interval_minutes = 180 WHERE id = ?")
        .run(id);
      const next = copy(list);
      (next[0] as ListedGroup).name = "Renamed";
      await t.run(next, NOW + HOUR);
      expect(
        t.all("SELECT name, enabled, min_interval_minutes FROM source_groups WHERE id = ?", id),
      ).toEqual([{ name: "Renamed", enabled: 0, min_interval_minutes: 180 }]);
    });

    test("a group left out is delisted at the first run only, keeps its rows, and is listed again when back", async () => {
      const t = world(limited);
      await t.run(list, NOW);
      const gone = list.find((g) => g.members) as ListedGroup;
      const rowsOf = () =>
        SOURCE_TABLES.filter((x) => x !== "source_facts").map((x) =>
          t.all(
            `SELECT * FROM ${x} WHERE ${x === "source_groups" ? "id" : "group_id"} = ?`,
            gone.id,
          ),
        );
      const kept = rowsOf();
      const without = list.filter((g) => g !== gone);
      expect((await t.run(without, NOW + HOUR)).delisted).toEqual([gone.id]);
      t.forget();
      expect((await t.run(without, NOW + 2 * HOUR)).delisted).toEqual([]);
      expect(t.touched()).toEqual([]);
      expect(t.all("SELECT delisted_at FROM source_facts WHERE group_id = ?", gone.id)).toEqual([
        { delisted_at: NOW + HOUR },
      ]);
      expect(rowsOf()).toEqual(kept);
      await t.run(list, NOW + 3 * HOUR);
      expect(t.all("SELECT delisted_at FROM source_facts WHERE group_id = ?", gone.id)).toEqual([
        { delisted_at: null },
      ]);
    });

    test("a row of layer 3 with no source_facts row is not touched, even when the list names it", async () => {
      const t = world(limited);
      const named = list[0]?.id ?? "";
      for (const id of ["verification", named]) {
        t.sqlite
          .query(
            "INSERT INTO source_groups (id, name, layer, enabled, min_interval_minutes) VALUES (?, 'Kept', 3, 0, 1440)",
          )
          .run(id);
      }
      t.forget();
      await t.run(list, NOW);
      await t.run(list.slice(2), NOW + HOUR);
      for (const id of ["verification", named]) {
        expect(t.all("SELECT name, layer, enabled FROM source_groups WHERE id = ?", id)).toEqual([
          { name: "Kept", layer: 3, enabled: 0 },
        ]);
        expect(t.touched().filter((w) => w.row === id || w.row.startsWith(`${id}:`))).toEqual([]);
        expect(t.all("SELECT * FROM source_facts WHERE group_id = ?", id)).toEqual([]);
      }
    });

    test("a refused write leaves every table as it was, fails the step, and the run fails before scan (L6)", async () => {
      const t = world(limited);
      await t.run(list.slice(1), NOW - HOUR);
      t.sqlite.exec(`CREATE TEMP TRIGGER refuse BEFORE INSERT ON main.source_texts
        BEGIN SELECT RAISE(ABORT, 'refused'); END`);
      const before = t.tables();
      let fetched = 0;
      const steps = buildSteps({
        blobs: memoryBlobs().blobs,
        fetch: (async () => {
          fetched++;
          return new Response("{}");
        }) as unknown as typeof fetch,
        model: { assign: null, summarize: null },
        site: { purge: async () => ({ purged: 0 }) },
        groups: list,
        adapters: {},
        mail: null,
      });
      const outcome = await runSlot(t.db, () => NOW, SLOT, steps, { maxAttempts: 2, leaseMs: 1 });
      expect(outcome).toMatchObject({ status: "failed", step: "sources" });
      expect(t.all("SELECT status FROM runs WHERE slot = ?", SLOT)).toEqual([{ status: "failed" }]);
      const recorded = t.all<{ step: string; status: string; error: string }>(
        "SELECT step, status, error FROM run_steps WHERE slot = ?",
        SLOT,
      );
      expect(recorded.map((r) => [r.step, r.status])).toEqual([["sources", "failed"]]);
      expect(recorded[0]?.error).toContain("refused");
      expect(fetched).toBe(0);
      expect(t.tables()).toEqual(before);
    });
  });
}
