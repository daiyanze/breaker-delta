/** The comparison report of ADR 0038: v2 and radar replayed over the same data. */
import { Database as SQLite } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { slotStart } from "@bd/core";
import { drizzleOver } from "@bd/db";
import { sqliteDatabase } from "@bd/db/bun";
import {
  type ComparisonReport,
  compareAlgorithms,
  formatReport,
  quantile,
  report,
  type TopicOutcomes,
} from "../src/core/compare.ts";
import { computeStep } from "../src/core/compute.ts";
import { loadExport } from "../src/local/compare.ts";
import { MIGRATIONS } from "../src/local/migrations.ts";
import { attended, migratedDatabase, SLOT } from "./helpers.ts";

const HOUR = 3_600_000;
const T = slotStart(SLOT);
const NEXT = "20261119T0600";

function seed(sqlite: SQLite) {
  const topic = (id: string, attention: number | null = 80) => {
    sqlite.run(
      "INSERT INTO topics (id, slug, name, state, created_at) VALUES (?1, ?1, ?1, 'echo', 0)",
      [id],
    );
    if (attention !== null) attended(sqlite, id, attention);
  };
  const echo = (id: string, topicId: string, group: string, seenAt: number, slot = SLOT) =>
    sqlite.run(
      `INSERT INTO echoes (id, url, group_id, title, excerpt, first_seen_at, first_slot, topic_id)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`,
      [
        id,
        `https://${id}.test/${id}`,
        group,
        `invented title ${id}`,
        `invented words ${id}`,
        seenAt,
        slot,
        topicId,
      ],
    );
  // A wave under both: a lab, a forum, a press report, then Google News an hour later.
  topic("both");
  echo("b1", "both", "official_blogs", T - 3 * HOUR);
  echo("b2", "both", "hackernews", T - 2 * HOUR);
  echo("b3", "both", "tech_media", T - HOUR);
  echo("b4", "both", "google_news", slotStart(NEXT) + 60_000, NEXT);
  // First-hand only: v2 calls it up, radar a resonance.
  topic("v2only");
  echo("v1", "v2only", "official_blogs", T - 3 * HOUR);
  echo("v2", "v2only", "hackernews", T - 2 * HOUR);
  echo("v3", "v2only", "github", T - HOUR);
  // Never attended: both hold it at echo, radar's open gate lets it through.
  topic("gated", null);
  echo("g1", "gated", "official_blogs", T - 3 * HOUR);
  echo("g2", "gated", "hackernews", T - 2 * HOUR);
  echo("g3", "gated", "tech_media", T - HOUR);
}

/** Runs compute for both slots on a fresh database, as the pipeline did, and replays it. */
async function compared(opts: { noGate?: boolean } = {}): Promise<{
  result: ComparisonReport;
  stored: SQLite;
  before: Buffer;
}> {
  const { sqlite } = migratedDatabase({ waveAlgorithm: "v2" });
  seed(sqlite);
  const orm = drizzleOver(sqliteDatabase(sqlite));
  for (const slot of [SLOT, NEXT]) {
    const at = slotStart(slot) + 120_000;
    await computeStep().run({ slot, db: orm, now: () => at, outputs: new Map() });
    sqlite.run(
      "INSERT INTO run_steps (slot, step, status, attempts, finished_at) VALUES (?1, 'compute', 'done', 1, ?2)",
      [slot, at],
    );
  }
  const before = sqlite.serialize();
  const copy = () => SQLite.deserialize(sqlite.serialize());
  const result = await compareAlgorithms(
    orm,
    drizzleOver(sqliteDatabase(copy())),
    drizzleOver(sqliteDatabase(copy())),
    opts,
  );
  return { result, stored: sqlite, before };
}

describe("compareAlgorithms", () => {
  test("counts each algorithm's waves, hours to wave and lead over mainstream news", async () => {
    const { result } = await compared();
    expect(result.slots).toBe(2);
    expect(result.topics).toBe(3);
    expect(result.summaries.v2).toMatchObject({ waves: 2, withMainstream: 1, ahead: 1 });
    expect(result.summaries.radar).toMatchObject({ waves: 1, withMainstream: 1, ahead: 1 });
    expect(result.summaries.radar.states).toEqual({ echo: 1, resonance: 1, wave: 1 });
    // The gate open: the never-attended topic is a wave too.
    expect(result.summaries.radarGateOpen.waves).toBe(2);
    expect(result.both.waves).toBe(1);
    expect(result.onlyV2).toBe(1);
    expect(result.onlyRadar).toBe(0);
    expect(result.largest.map((d) => [d.id, d.v2, d.radar])).toEqual([
      ["v2only", "up", "resonance"],
    ]);
  });

  test("noGate: data from before the gate replays v2 without it", async () => {
    const { result } = await compared({ noGate: true });
    // The never-attended topic forms under both: neither has a gate.
    expect(result.summaries.v2.waves).toBe(3);
    expect(result.summaries.radar.waves).toBe(2);
    expect(result.summaries.radarGateOpen.waves).toBe(2);
  });

  test("writes nothing to the stored database", async () => {
    const { stored, before } = await compared();
    expect(stored.serialize()).toEqual(before);
  });

  test("the report has ids, states and numbers, never echo text (invariant 6)", async () => {
    const { result } = await compared();
    const text = formatReport(result);
    expect(text).toContain("| v2only | up | resonance |");
    expect(text).not.toContain("invented");
    expect(text).not.toContain(".test");
  });
});

describe("report", () => {
  const t = (
    id: string,
    v2: number | null,
    radar: number | null,
    mainstreamAt: number | null = null,
  ): TopicOutcomes => ({
    id,
    firstSeenAt: 0,
    mainstreamAt,
    by: {
      v2: { state: v2 === null ? "echo" : "up", waveAt: v2 },
      radar: { state: radar === null ? "echo" : "wave", waveAt: radar },
      radarGateOpen: { state: radar === null ? "echo" : "wave", waveAt: radar },
    },
  });

  test("a wave under one algorithm only ranks above any timing gap, then by gap, then by id", () => {
    const r = report(
      [
        t("a", 10 * HOUR, 2 * HOUR),
        t("b", 5 * HOUR, null),
        t("c", null, 9 * HOUR),
        t("d", 4 * HOUR, 4 * HOUR),
        t("e", 9 * HOUR, null),
      ],
      ["s1"],
      10 * HOUR,
    );
    expect(r.largest.map((d) => d.id)).toEqual(["b", "c", "e", "a"]);
    expect(r.both).toEqual({ waves: 2, radarEarlierHours: 0 });
    expect(r.largest[0]).toEqual({
      id: "b",
      v2: "up",
      radar: "echo",
      v2ToWaveHours: 5,
      radarToWaveHours: null,
    });
  });

  test("lead counts hours from the wave to the first mainstream echo", () => {
    const r = report([t("a", HOUR, 2 * HOUR, 4 * HOUR), t("b", 6 * HOUR, null, 5 * HOUR)], [], 0);
    expect(r.summaries.v2).toMatchObject({
      withMainstream: 2,
      ahead: 1,
      leadHours: { median: -1, p90: 3 },
    });
    expect(r.summaries.radar).toMatchObject({ withMainstream: 1, ahead: 1 });
  });

  test("quantile is the nearest rank, rounded to a tenth", () => {
    expect(quantile([], 0.5)).toBeNull();
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2);
    expect(quantile([1.234, 5], 0.9)).toBe(5);
  });
});

describe("loadExport", () => {
  test("a D1 export from before migration 0024 gets the event tables", () => {
    const before = MIGRATIONS.filter((m) => m.name < "0024");
    const text = [
      ...before.map((m) => m.sql),
      "CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP);",
      ...before.map((m) => `INSERT INTO d1_migrations (name) VALUES ('${m.name}');`),
    ].join("\n");
    const db = loadExport(text);
    expect(
      db
        .query(
          "SELECT name FROM sqlite_master WHERE name IN ('event_points', 'event_deliveries') ORDER BY name",
        )
        .all(),
    ).toEqual([{ name: "event_deliveries" }, { name: "event_points" }]);
    expect(
      db
        .query("SELECT COUNT(*) AS n FROM pragma_table_info('topics') WHERE name = 'event_state'")
        .get(),
    ).toEqual({ n: 1 });
  });
});
