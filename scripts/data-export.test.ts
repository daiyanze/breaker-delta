/**
 * The public data export (#85): which tables go out, what is blanked, and
 * that a restore gives back the rows it exported.
 */
import { Database as SQLite } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { migrate } from "../apps/pipeline/src/local/migrate.ts";
import { seedRun } from "../apps/pipeline/src/local/seed.ts";
import { exportFiles, LEFT_OUT, REDACT, restoreFiles, TABLES } from "./data-export.ts";

function tablesOf(db: SQLite): string[] {
  return (
    db
      .query(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
      )
      .all() as { name: string }[]
  ).map((r) => r.name);
}

describe("data export", () => {
  test("every content table is either exported or left out on purpose", () => {
    const db = new SQLite(":memory:");
    migrate(db);
    const listed = new Set<string>([...TABLES, ...Object.keys(LEFT_OUT)]);
    expect(tablesOf(db).filter((t) => !listed.has(t))).toEqual([]);
    expect(TABLES.filter((t) => t in LEFT_OUT)).toEqual([]);
    for (const table of Object.keys(REDACT)) expect(TABLES).toContain(table as never);
  });

  test("editors become desk, errors become null, left-out tables are absent", () => {
    const db = new SQLite(":memory:");
    migrate(db);
    db.run(
      "INSERT INTO topics (id, slug, name, state, created_at) VALUES ('t1', 's', 'n', 'echo', 1)",
    );
    db.run(
      `INSERT INTO topic_edits (id, topic_id, kind, editor, at) VALUES
         (1, 't1', 'rename', 'owner@example.org', 1), (2, 't1', 'rename', 'pipeline', 2)`,
    );
    db.run("INSERT INTO runs (slot, status, started_at) VALUES ('20261119T0500', 'failed', 1)");
    db.run(
      "INSERT INTO run_steps (slot, step, status, attempts, error, finished_at) VALUES ('20261119T0500', 'scan', 'failed', 3, 'Error: host.example said no', 2)",
    );
    const files = exportFiles(db);
    const all = [...files.values()].join("\n");
    expect(all).not.toContain("owner@example.org");
    expect(all).not.toContain("host.example");
    expect(files.get("tables/topic_edits.jsonl")).toContain('"editor":"desk"');
    expect(files.get("tables/topic_edits.jsonl")).toContain('"editor":"pipeline"');
    for (const t of Object.keys(LEFT_OUT)) expect(files.has(`tables/${t}.jsonl`)).toBe(false);
  });

  test("a restore gives back every exported row, and exporting it again gives the same files", async () => {
    const { sqlite } = await seedRun({ start: Date.UTC(2026, 10, 19, 5), runs: 2 });
    const first = exportFiles(sqlite);
    const restored = new SQLite(":memory:");
    const manifest = restoreFiles(restored, (p) => {
      const text = first.get(p);
      if (text === undefined) throw new Error(`no ${p}`);
      return text;
    });
    expect(Object.values(manifest.tables).some((t) => t.rows > 0)).toBe(true);
    expect(exportFiles(restored)).toEqual(first);
  });

  test("a restore refuses an export from a newer schema", () => {
    const db = new SQLite(":memory:");
    migrate(db);
    const files = exportFiles(db);
    const manifest = JSON.parse(files.get("manifest.json") ?? "{}");
    manifest.migrations.push("9999_future.sql");
    files.set("manifest.json", JSON.stringify(manifest));
    expect(() => restoreFiles(new SQLite(":memory:"), (p) => files.get(p) ?? "")).toThrow(
      /9999_future/,
    );
  });
});
