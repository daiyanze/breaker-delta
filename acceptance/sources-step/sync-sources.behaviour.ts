/**
 * Acceptance behaviour for `syncSources` and the sources step (ADR 0021,
 * section 3), written against the contract in the ADR, not against the
 * writer's code. Not named `*.test.ts`, so `bun test` from the root does not
 * pick it up; the numbered checks run it by path.
 *
 * Every write to the four tables is logged by TEMP triggers (an upsert that
 * rewrites the same values is logged too), and the Database port counts every
 * `run` and `batch` that reaches it.
 */
import { describe, expect, test } from "bun:test";
import { runSlot } from "../../apps/pipeline/src/core/runner.ts";
import { sourcesStep, syncSources } from "../../apps/pipeline/src/core/sources.ts";
import { buildSteps } from "../../apps/pipeline/src/core/steps.ts";
import { LAUNCH_GROUPS, type ListedGroup } from "../../apps/pipeline/src/sources/launch-groups.ts";
import {
  d1Limited,
  memoryBlobs,
  migratedDatabase,
  NOW,
  SLOT,
} from "../../apps/pipeline/test/helpers.ts";
import { drizzleOver } from "../../packages/db/src/index.ts";
import type { Database } from "../../packages/ports/src/index.ts";

const HOUR = 3_600_000;
const TABLES = ["source_groups", "source_facts", "source_texts", "source_members"] as const;

/** 60 groups: the launch list three times, ids and names suffixed. */
const SIXTY: ListedGroup[] = [0, 1, 2].flatMap((n) =>
  LAUNCH_GROUPS.map((g) => ({
    ...g,
    id: `${g.id}_${n}`,
    name: `${g.name} ${n}`,
    ...(g.members ? { members: g.members.map((m) => ({ ...m, name: `${m.name} ${n}` })) } : {}),
  })),
);

function clone(list: readonly ListedGroup[]): ListedGroup[] {
  return list.map((g) => structuredClone(g) as ListedGroup);
}

function setup(limited: boolean) {
  const { sqlite, db: plain } = migratedDatabase();
  const base = limited ? d1Limited(plain) : plain;
  const port = { run: 0, batch: 0 };
  const counted: Database = {
    ...base,
    run: (sql, ...p) => {
      port.run++;
      return base.run(sql, ...p);
    },
    batch: (st) => {
      port.batch++;
      return base.batch(st);
    },
  };
  const db = drizzleOver(counted);
  sqlite.exec("CREATE TEMP TABLE writes (tbl TEXT, op TEXT, k TEXT)");
  const keys: Record<string, string> = {
    source_groups: "X.id",
    source_facts: "X.group_id",
    source_texts: "X.group_id || '/' || X.lang",
    source_members: "X.group_id || '/' || X.position",
  };
  for (const t of TABLES) {
    for (const [op, row] of [
      ["INSERT", "NEW"],
      ["UPDATE", "NEW"],
      ["DELETE", "OLD"],
    ] as const) {
      sqlite.exec(
        `CREATE TEMP TRIGGER log_${t}_${op} AFTER ${op} ON main.${t} BEGIN INSERT INTO writes VALUES ('${t}', '${op}', ${keys[t]?.replaceAll("X.", `${row}.`)}); END`,
      );
    }
  }
  const q = <T>(sql: string, ...params: (string | number | null)[]) =>
    sqlite.query(sql).all(...params) as T[];
  const writes = () => q<{ tbl: string; op: string; k: string }>("SELECT * FROM writes");
  const reset = () => {
    sqlite.exec("DELETE FROM writes");
    port.run = 0;
    port.batch = 0;
  };
  const snapshot = () =>
    Object.fromEntries(TABLES.map((t) => [t, q(`SELECT * FROM ${t} ORDER BY 1, 2`)]));
  /** One run's sources step, called as the runner calls it. */
  const step = async (groups: readonly ListedGroup[], now: number) =>
    sourcesStep({ groups }).run({ slot: SLOT, db, now: () => now, outputs: new Map() });
  return { sqlite, db, q, writes, reset, snapshot, port, step };
}

const members = (g: ListedGroup) => g.members?.map((m) => m.name) ?? [];

function suite(label: string, limited: boolean, list: readonly ListedGroup[]) {
  describe(label, () => {
    test("before any run, on an empty migrated database, writes the list; the first run then writes nothing", async () => {
      const t = setup(limited);
      expect(t.q("SELECT * FROM runs")).toEqual([]);
      await syncSources(t.db, list, NOW);
      expect(t.q("SELECT * FROM runs")).toEqual([]);
      const rows = t.q<{
        id: string;
        name: string;
        layer: number;
        enabled: number;
        min_interval_minutes: number;
      }>("SELECT * FROM source_groups ORDER BY id");
      expect(rows.length).toBe(list.length);
      for (const g of list) {
        const row = rows.find((r) => r.id === g.id);
        expect(row).toEqual({
          id: g.id,
          name: g.name,
          layer: g.tier === "first_hand" ? 1 : 2,
          enabled: 1,
          min_interval_minutes: g.minIntervalMinutes,
        });
        const facts = t.q<{ category: string; delisted_at: number | null }>(
          "SELECT category, delisted_at FROM source_facts WHERE group_id = ?",
          g.id,
        );
        expect(facts).toEqual([{ category: g.category, delisted_at: null }]);
        const texts = t.q<{ lang: string; description: string }>(
          "SELECT lang, description FROM source_texts WHERE group_id = ? ORDER BY lang",
          g.id,
        );
        expect(Object.fromEntries(texts.map((x) => [x.lang, x.description]))).toEqual({
          ...g.description,
        });
        if (g.members) {
          const names = t
            .q<{ name: string }>(
              "SELECT name FROM source_members WHERE group_id = ? ORDER BY position",
              g.id,
            )
            .map((m) => m.name);
          expect(names).toEqual(members(g));
        }
      }
      t.reset();
      await t.step(list, NOW + HOUR);
      expect(t.writes()).toEqual([]);
      expect(t.port).toEqual({ run: 0, batch: 0 });
    });

    test("enabled 0 set between syncSources and the first run stays", async () => {
      const t = setup(limited);
      const id = list[0]?.id ?? "";
      await syncSources(t.db, list, NOW);
      t.sqlite.query("UPDATE source_groups SET enabled = 0 WHERE id = ?").run(id);
      await t.step(list, NOW + HOUR);
      expect(t.q("SELECT enabled FROM source_groups WHERE id = ?", id)).toEqual([{ enabled: 0 }]);
    });

    test("two syncSources started at once on an empty database both succeed and leave each row once", async () => {
      const t = setup(limited);
      const results = await Promise.allSettled([
        syncSources(t.db, list, NOW),
        syncSources(t.db, list, NOW),
      ]);
      expect(results.map((r) => r.status)).toEqual(["fulfilled", "fulfilled"]);
      expect(t.q("SELECT COUNT(*) AS n FROM source_groups")).toEqual([{ n: list.length }]);
      expect(t.q("SELECT COUNT(*) AS n FROM source_facts")).toEqual([{ n: list.length }]);
      const langs = list.reduce((n, g) => n + Object.keys(g.description).length, 0);
      expect(t.q("SELECT COUNT(*) AS n FROM source_texts")).toEqual([{ n: langs }]);
      const named = list.reduce((n, g) => n + members(g).length, 0);
      const extra = t.q<{ n: number }>(
        "SELECT COUNT(*) AS n FROM source_members m WHERE m.group_id IN (SELECT value FROM json_each(?))",
        JSON.stringify(list.filter((g) => g.members).map((g) => g.id)),
      );
      expect(extra).toEqual([{ n: named }]);
    });

    test("a second run writes nothing: no run or batch reaches the port", async () => {
      const t = setup(limited);
      await t.step(list, NOW);
      t.reset();
      await t.step(list, NOW + HOUR);
      expect(t.writes()).toEqual([]);
      expect(t.port).toEqual({ run: 0, batch: 0 });
    });

    test("a changed name, text, member or category is written and nothing else is", async () => {
      const t = setup(limited);
      await t.step(list, NOW);
      const next = clone(list);
      const plainIdx = next.findIndex((g) => !g.members);
      const bundleIdx = next.findIndex((g) => g.members && g.members.length > 1);
      const [a, b, c, d] = [
        next[plainIdx] as ListedGroup,
        next[(plainIdx + 1) % next.length] as ListedGroup,
        next[bundleIdx] as ListedGroup,
        next[(bundleIdx + 2) % next.length] as ListedGroup,
      ];
      a.name = `${a.name} renamed`;
      (b.description as Record<string, string>).en = `${b.description.en} changed`;
      const members2 = [...(c.members ?? [])];
      members2[1] = { ...(members2[1] as { name: string; url: string }), name: "Renamed member" };
      c.members = members2;
      d.category = d.category === "press" ? "forum" : "press";
      const before = t.snapshot();
      t.reset();
      await t.step(next, NOW + HOUR);
      const keys = t
        .writes()
        .map((w) => `${w.tbl} ${w.k}`)
        .sort();
      expect(keys).toEqual(
        [
          `source_groups ${a.id}`,
          `source_texts ${b.id}/en`,
          `source_members ${c.id}/${t.q<{ position: number }>("SELECT position FROM source_members WHERE group_id = ? ORDER BY position", c.id)[1]?.position}`,
          `source_facts ${d.id}`,
        ].sort(),
      );
      const after = t.snapshot();
      expect(t.q("SELECT name FROM source_groups WHERE id = ?", a.id)).toEqual([{ name: a.name }]);
      expect(
        t.q("SELECT description FROM source_texts WHERE group_id = ? AND lang = 'en'", b.id),
      ).toEqual([{ description: b.description.en }]);
      expect(
        t
          .q<{ name: string }>(
            "SELECT name FROM source_members WHERE group_id = ? ORDER BY position",
            c.id,
          )
          .map((m) => m.name),
      ).toEqual(members(c));
      expect(t.q("SELECT category FROM source_facts WHERE group_id = ?", d.id)).toEqual([
        { category: d.category },
      ]);
      expect(after.source_groups.length).toBe(before.source_groups.length);
    });

    test("enabled 0 and another interval set between runs stay after a run that renames the group", async () => {
      const t = setup(limited);
      await t.step(list, NOW);
      const id = list[0]?.id ?? "";
      t.sqlite
        .query("UPDATE source_groups SET enabled = 0, min_interval_minutes = 777 WHERE id = ?")
        .run(id);
      const next = clone(list);
      (next[0] as ListedGroup).name = "A new name";
      await t.step(next, NOW + HOUR);
      expect(
        t.q("SELECT name, enabled, min_interval_minutes FROM source_groups WHERE id = ?", id),
      ).toEqual([{ name: "A new name", enabled: 0, min_interval_minutes: 777 }]);
    });

    test("a group left out gets delisted_at at the first run only and keeps its rows; back in the list it is null", async () => {
      const t = setup(limited);
      await t.step(list, NOW);
      const gone = list.find((g) => g.members) as ListedGroup;
      const keep = (id: string) => ({
        g: t.q("SELECT * FROM source_groups WHERE id = ?", id),
        x: t.q("SELECT * FROM source_texts WHERE group_id = ? ORDER BY lang", id),
        m: t.q("SELECT * FROM source_members WHERE group_id = ? ORDER BY position", id),
      });
      const rowsBefore = keep(gone.id);
      const without = list.filter((g) => g.id !== gone.id);
      await t.step(without, NOW + HOUR);
      expect(t.q("SELECT delisted_at FROM source_facts WHERE group_id = ?", gone.id)).toEqual([
        { delisted_at: NOW + HOUR },
      ]);
      t.reset();
      await t.step(without, NOW + 2 * HOUR);
      expect(t.q("SELECT delisted_at FROM source_facts WHERE group_id = ?", gone.id)).toEqual([
        { delisted_at: NOW + HOUR },
      ]);
      expect(t.writes()).toEqual([]);
      expect(keep(gone.id)).toEqual(rowsBefore);
      await t.step(list, NOW + 3 * HOUR);
      expect(t.q("SELECT delisted_at FROM source_facts WHERE group_id = ?", gone.id)).toEqual([
        { delisted_at: null },
      ]);
    });

    test("a row of layer 3 with no source_facts row is not touched", async () => {
      const t = setup(limited);
      t.sqlite
        .query(
          "INSERT INTO source_groups (id, name, layer, enabled, min_interval_minutes) VALUES ('verif_only', 'Verif', 3, 0, 1440)",
        )
        .run();
      t.reset();
      await t.step(list, NOW);
      await t.step(list.slice(1), NOW + HOUR);
      expect(t.q("SELECT * FROM source_groups WHERE id = 'verif_only'")).toEqual([
        { id: "verif_only", name: "Verif", layer: 3, enabled: 0, min_interval_minutes: 1440 },
      ]);
      expect(t.q("SELECT * FROM source_facts WHERE group_id = 'verif_only'")).toEqual([]);
      expect(t.writes().filter((w) => w.k.startsWith("verif_only"))).toEqual([]);
    });

    test("a failing write leaves every table as it was, is the step's failure record, and the run ends failed with no scan", async () => {
      for (const refused of ["source_members", "source_groups"]) {
        const t = setup(limited);
        t.sqlite.exec(
          `CREATE TEMP TRIGGER refuse_ins BEFORE INSERT ON main.${refused} BEGIN SELECT RAISE(ABORT, 'refused'); END;
           CREATE TEMP TRIGGER refuse_upd BEFORE UPDATE ON main.${refused} BEGIN SELECT RAISE(ABORT, 'refused'); END;`,
        );
        const before = t.snapshot();
        let fetches = 0;
        const steps = buildSteps({
          blobs: memoryBlobs().blobs,
          fetch: (async () => {
            fetches++;
            return new Response("{}");
          }) as unknown as typeof fetch,
          model: { assign: null, summarize: null },
          site: { purge: async () => ({ purged: 0 }) },
          groups: list,
          adapters: {},
        });
        expect(steps[0]?.name).toBe("sources");
        const outcome = await runSlot(t.db, () => NOW, SLOT, steps, {
          maxAttempts: 2,
          leaseMs: 60_000,
        });
        expect(outcome.status).toBe("failed");
        expect(t.q("SELECT status FROM runs WHERE slot = ?", SLOT)).toEqual([{ status: "failed" }]);
        const recorded = t.q<{ step: string; status: string; error: string | null }>(
          "SELECT step, status, error FROM run_steps WHERE slot = ?",
          SLOT,
        );
        expect(recorded.map((r) => [r.step, r.status])).toEqual([["sources", "failed"]]);
        expect(recorded[0]?.error ?? "").not.toBe("");
        expect(fetches).toBe(0);
        expect(t.snapshot()).toEqual(before);
      }
    });
  });
}

suite("launch list", false, LAUNCH_GROUPS);
suite("d1Limited, 60 groups", true, SIXTY);
