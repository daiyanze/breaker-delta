/** The morning mail's digest with radar (ADR 0038): what it carries, and never twice. */
import { describe, expect, test } from "bun:test";
import { SettingsSchema } from "@bd/contracts";
import { drizzleOver } from "@bd/db";
import { morningDigest } from "../src/core/mail/digest.ts";
import { migratedDatabase, SLOT } from "./helpers.ts";

const NOW = Date.UTC(2026, 10, 20, 7);

function setup() {
  const { sqlite, db } = migratedDatabase();
  sqlite.run("INSERT INTO runs (slot, status, started_at) VALUES (?1, 'done', 0)", [SLOT]);
  const topic = (id: string) =>
    sqlite.run(
      "INSERT INTO topics (id, slug, name, state, created_at) VALUES (?1, ?1 || '-slug', ?1, 'echo', 0)",
      [id],
    );
  const point = (id: string, state: string, early: number, heat: number, revision = 1) =>
    sqlite.run(
      `INSERT OR REPLACE INTO event_points (slot, topic_id, state, early, heat, peak_heat, wave_at,
        first_seen_at, lead_hours, to_wave_hours, momentum, rising, participants, revision)
        VALUES (?1, ?2, ?3, ?4, ?5, ?5, NULL, 0, NULL, NULL, 0, 0, 3, ?6)`,
      [SLOT, id, state, early, heat, revision],
    );
  for (const id of ["calm", "loud", "early", "quiet"]) topic(id);
  point("calm", "wave", 50, 10);
  point("loud", "wave", 40, 90);
  point("early", "resonance", 70, 1);
  point("quiet", "echo", 99, 99);
  const rows = () =>
    sqlite
      .query(
        "SELECT event_id, revision, kind, reason FROM event_deliveries ORDER BY reason, event_id",
      )
      .all();
  return { db, point, rows, orm: drizzleOver(db) };
}

const radar = SettingsSchema.parse({ waveAlgorithm: "radar" });

describe("morningDigest", () => {
  test("with v2 there is none, and nothing is recorded", async () => {
    const t = setup();
    expect(
      await morningDigest(t.db, SettingsSchema.parse({ waveAlgorithm: "v2" }), "2026-11-20", NOW),
    ).toBeNull();
    expect(t.rows()).toEqual([]);
  });

  test("carries waves and resonances, records each once per edition, and reads them back", async () => {
    const t = setup();
    const first = await morningDigest(t.db, radar, "2026-11-20", NOW);
    expect([...(first?.ids ?? [])].sort()).toEqual(["calm", "early", "loud"]);
    expect([...(first?.slugs ?? [])].sort()).toEqual(["calm-slug", "early-slug", "loud-slug"]);
    // A retry, or a reader's own render later, reads the same back and writes nothing.
    expect(await morningDigest(t.db, radar, "2026-11-20", NOW + 60_000)).toEqual(first);
    expect(t.rows()).toHaveLength(3);
  });

  test("an event comes back the next day only when its revision moved", async () => {
    const t = setup();
    await morningDigest(t.db, radar, "2026-11-20", NOW);
    t.point("loud", "wave", 40, 95, 2);
    const next = await morningDigest(t.db, radar, "2026-11-21", NOW + 86_400_000);
    expect([...(next?.ids ?? [])]).toEqual(["loud"]);
    expect(t.rows()).toContainEqual({
      event_id: "loud",
      revision: 2,
      kind: "digest",
      reason: "morning:2026-11-21",
    });
  });

  test("digestMaxItems caps it, waves by heat first", async () => {
    const t = setup();
    const one = SettingsSchema.parse({
      waveAlgorithm: "radar",
      radarParams: { digestMaxItems: 1 },
    });
    expect([...((await morningDigest(t.db, one, "2026-11-20", NOW))?.ids ?? [])]).toEqual(["loud"]);
  });
});
