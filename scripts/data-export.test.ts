/**
 * The public data export (#85): which tables go out, what is blanked, and
 * that a restore gives back the rows it exported.
 */
import { Database as SQLite } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { migrate } from "../apps/pipeline/src/local/migrate.ts";
import { MIGRATIONS } from "../apps/pipeline/src/local/migrations.ts";
import { seedRun } from "../apps/pipeline/src/local/seed.ts";
import {
  appliedMigrations,
  exportFiles,
  LEFT_OUT,
  REDACT,
  restoreFiles,
  TABLES,
} from "./data-export.ts";

function tablesOf(db: SQLite): string[] {
  return (
    db
      .query(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
      )
      .all() as { name: string }[]
  ).map((r) => r.name);
}

/**
 * Every column of every exported table, as reviewed for #85. A migration that
 * adds a column fails this test until the column is added here (it goes out)
 * or blanked in `REDACT`: a new column is never published unseen.
 */
const REVIEWED_COLUMNS: Record<string, string[]> = {
  topic_attention: [
    "id",
    "topic_id",
    "slot",
    "vote",
    "participants",
    "content_type",
    "significance",
    "novelty",
    "credibility",
    "resonance",
    "actionability",
    "score",
    "provider",
    "model",
    "prompt_version",
    "at",
  ],
  settings: ["id", "json", "updated_at"],
  settings_history: ["id", "json", "changed_at"],
  source_groups: ["id", "name", "layer", "enabled", "min_interval_minutes"],
  source_facts: ["group_id", "category", "delisted_at"],
  source_texts: ["group_id", "lang", "description"],
  source_members: ["group_id", "position", "name"],
  runs: [
    "slot",
    "status",
    "started_at",
    "finished_at",
    "lease_until",
    "rows_written",
    "retries",
    "retried_at",
    "retried_by",
  ],
  run_steps: [
    "slot",
    "step",
    "status",
    "attempts",
    "output",
    "error",
    "finished_at",
    "rows_written",
  ],
  scan_results: ["id", "slot", "group_id", "ok", "http_status", "item_count", "error"],
  echoes: [
    "id",
    "url",
    "group_id",
    "title",
    "lang",
    "excerpt",
    "published_at",
    "first_seen_at",
    "first_slot",
    "topic_id",
    // ADR 0031: the publisher's preview image address, which the site shows.
    "image_url",
    "image_width",
    "image_height",
    // #655: the model's scope verdict, a label, no text.
    "scope",
  ],
  echo_metrics: ["echo_id", "slot", "heat", "seen_at"],
  topics: [
    "id",
    "slug",
    "name",
    "state",
    "created_at",
    "formed_at",
    "went_flat_at",
    "merged_into",
    "merged_at",
    "imported_from",
    "legacy_slug",
    // #655: one of the settings' category keys.
    "category",
    // ADR 0038: radar's latest state.
    "event_state",
  ],
  topic_aliases: ["topic_id", "alias", "created_at"],
  topic_edits: ["id", "kind", "topic_id", "other_topic_id", "echo_id", "detail", "editor", "at"],
  // ADR 0031: a topic's image hidden or shown again; the editor goes out as "desk".
  image_hides: ["id", "topic_id", "hidden", "editor", "at"],
  wave_points: [
    "slot",
    "topic_id",
    "state",
    "height",
    "rank",
    "source_count",
    "echo_count",
    "new_participants",
  ],
  // ADR 0038: radar's result per topic and slot, numbers only.
  event_points: [
    "slot",
    "topic_id",
    "state",
    "early",
    "heat",
    "peak_heat",
    "wave_at",
    "first_seen_at",
    "lead_hours",
    "to_wave_hours",
    "momentum",
    "rising",
    "participants",
    "revision",
  ],
  event_deliveries: ["event_id", "revision", "kind", "reason", "at"],
  summaries: [
    "id",
    "topic_id",
    "version",
    "status",
    "reason",
    "writer",
    "unverified",
    "source_text_read",
    "risk_flags",
    "slot",
    "created_at",
    "model",
    "prompt_version",
    // #659: a yes/no, no model text; exported as is.
    "facts_not_found",
  ],
  summary_texts: ["summary_id", "lang", "title", "body"],
  summary_evidence: ["summary_id", "echo_id"],
  events: [
    "id",
    "type",
    "topic_id",
    "slot",
    "at",
    "summary_id",
    "verdict_id",
    "correction_id",
    "detail",
  ],
  predictions: [
    "id",
    "topic_id",
    "summary_id",
    "lang",
    "criterion",
    "hash",
    "registered_at",
    "due_at",
  ],
  verdicts: [
    "id",
    "prediction_id",
    "outcome",
    "status",
    "lang",
    "reason",
    "evidence_ids",
    "revises",
    "writer",
    "editor",
    "decided_at",
  ],
  evidence: [
    "id",
    "prediction_id",
    "source_id",
    "kind",
    "url",
    "title",
    "publisher",
    "published_at",
    "detail",
    "fetched_at",
  ],
  review_attempts: ["prediction_id", "attempts", "last_attempt_at"],
  corrections: ["id", "summary_id", "kind", "editor", "at"],
  correction_texts: ["correction_id", "lang", "text"],
};

describe("data export", () => {
  test("every content table is either exported or left out on purpose", () => {
    const db = new SQLite(":memory:");
    migrate(db);
    const listed = new Set<string>([...TABLES, ...Object.keys(LEFT_OUT)]);
    expect(tablesOf(db).filter((t) => !listed.has(t))).toEqual([]);
    expect(TABLES.filter((t) => t in LEFT_OUT)).toEqual([]);
    for (const table of Object.keys(REDACT)) expect(TABLES).toContain(table as never);
  });

  test("every exported table's columns were reviewed", () => {
    const db = new SQLite(":memory:");
    migrate(db);
    const now: Record<string, string[]> = {};
    for (const t of TABLES) {
      now[t] = (db.query(`PRAGMA table_info("${t}")`).all() as { name: string }[]).map(
        (c) => c.name,
      );
    }
    expect(now).toEqual(REVIEWED_COLUMNS);
  });

  test("the migrations are read from D1's d1_migrations too", () => {
    const db = new SQLite(":memory:");
    migrate(db);
    db.run("CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY, name TEXT, applied_at TEXT)");
    db.run("INSERT INTO d1_migrations (name, applied_at) SELECT name, 'x' FROM _migrations");
    const local = appliedMigrations(db);
    db.run("DROP TABLE _migrations");
    expect(appliedMigrations(db)).toEqual(local);
    expect(local.length).toBeGreaterThan(0);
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
    db.run(
      "INSERT INTO runs (slot, status, started_at, retries, retried_at, retried_by) VALUES ('20261119T0500', 'failed', 1, 1, 3, 'owner@example.org')",
    );
    db.run(
      "INSERT INTO run_steps (slot, step, status, attempts, error, finished_at) VALUES ('20261119T0500', 'scan', 'failed', 3, 'Error: host.example said no', 2)",
    );
    const files = exportFiles(db);
    const all = [...files.values()].join("\n");
    expect(all).not.toContain("owner@example.org");
    expect(all).not.toContain("host.example");
    expect(files.get("tables/topic_edits.jsonl")).toContain('"editor":"desk"');
    expect(files.get("tables/topic_edits.jsonl")).toContain('"editor":"pipeline"');
    expect(files.get("tables/runs.jsonl")).toContain('"retried_by":"desk"');
    for (const t of Object.keys(LEFT_OUT)) expect(files.has(`tables/${t}.jsonl`)).toBe(false);
    expect(REDACT.echoes?.excerpt?.("fetched article text")).toBeNull();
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

  test("a database on an older schema exports the tables it has, and restores to that schema", () => {
    // Production D1 before its pending migrations are applied: the first two
    // only, recorded in d1_migrations as a `wrangler d1 export` keeps them.
    const db = new SQLite(":memory:");
    migrate(db, MIGRATIONS.slice(0, 2));
    db.run("CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY, name TEXT, applied_at TEXT)");
    db.run("INSERT INTO d1_migrations (name, applied_at) SELECT name, 'x' FROM _migrations");
    db.run("DROP TABLE _migrations");
    db.run("INSERT INTO runs (slot, status, started_at) VALUES ('20261119T0500', 'done', 1)");
    const files = exportFiles(db);
    const manifest = JSON.parse(files.get("manifest.json") ?? "{}");
    expect(manifest.migrations).toEqual(MIGRATIONS.slice(0, 2).map((m) => m.name));
    const present = new Set(tablesOf(db));
    const exported = Object.keys(manifest.tables);
    expect(exported.length).toBeGreaterThan(0);
    expect(exported.length).toBeLessThan(TABLES.length);
    for (const t of exported) expect(present.has(t)).toBe(true);
    for (const t of TABLES) expect(files.has(`tables/${t}.jsonl`)).toBe(present.has(t));
    expect(manifest.tables.runs).toEqual({ rows: 1 });
    const restored = new SQLite(":memory:");
    restoreFiles(restored, (p) => files.get(p) ?? "");
    expect(new Set(tablesOf(restored))).toEqual(
      new Set([...tablesOf(db), "_migrations"].filter((t) => t !== "d1_migrations")),
    );
    expect(exportFiles(restored)).toEqual(files);
  });

  test("a table its applied migrations create but the database lacks fails the export", () => {
    const db = new SQLite(":memory:");
    migrate(db);
    db.run("DROP TABLE runs");
    expect(() => exportFiles(db)).toThrow(/runs is missing/);
  });

  test("a database with a migration this checkout lacks fails the export", () => {
    const db = new SQLite(":memory:");
    migrate(db);
    db.run("INSERT INTO _migrations (name, applied_at) VALUES ('9999_future.sql', 1)");
    expect(() => exportFiles(db)).toThrow(/9999_future/);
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
