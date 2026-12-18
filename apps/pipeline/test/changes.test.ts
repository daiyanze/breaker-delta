/** The changes step (M1-14, #30) on an in-memory database. */
import { describe, expect, test } from "bun:test";
import { slotStart } from "@bd/core";
import { drizzleOver } from "@bd/db";
import { type ChangesOutput, changesStep } from "../src/core/changes.ts";
import { computeStep } from "../src/core/compute.ts";
import type { StepContext } from "../src/core/runner.ts";
import { changeSettings } from "../src/core/settings.ts";
import { attended, migratedDatabase, NOW, SLOT } from "./helpers.ts";

const DAY = 86_400_000;
/** Events are dated at the slot's start. */
const T = slotStart(SLOT);
/** The run before SLOT, and the slots 24 hours before each. */
const PREV = "20261119T0400";
const DAY_BEFORE = "20261118T0500";
const DAY_BEFORE_PREV = "20261118T0400";

function setup() {
  const { db, sqlite } = migratedDatabase({ waveAlgorithm: "v2" });
  const orm = drizzleOver(db);
  const ctx = (slot = SLOT): StepContext => ({
    slot,
    db: orm,
    now: () => NOW,
    outputs: new Map(),
  });
  const run = async (slot = SLOT) => (await changesStep().run(ctx(slot))) as ChangesOutput;
  /** A point; `momentum` its new participants (#676), null for none. */
  const point = (
    slot: string,
    topicId: string,
    state: string,
    height: number,
    momentum: number | null = null,
  ) =>
    sqlite.run(
      `INSERT INTO wave_points
         (slot, topic_id, state, height, rank, source_count, echo_count, new_participants)
       VALUES (?1, ?2, ?3, ?4, NULL, 3, 3, ?5)`,
      [slot, topicId, state, height, momentum],
    );
  const events = () =>
    sqlite.query("SELECT type, topic_id, slot, at, detail FROM events ORDER BY id").all() as {
      type: string;
      topic_id: string;
      slot: string;
      at: number;
      detail: string | null;
    }[];
  return { sqlite, orm, ctx, run, point, events };
}

/** A wave up 24 hours ago at height 100, whose momentum goes from `prev` at PREV to `now`. */
function risingWave(t: ReturnType<typeof setup>, id: string, now: number, prev = 1) {
  t.point(DAY_BEFORE, id, "up", 100, 0);
  t.point(PREV, id, "up", 120, prev);
  t.point(SLOT, id, "up", 160, now);
}

describe("went flat", () => {
  test("a point that is flat after an up point writes one went_flat event", async () => {
    const t = setup();
    t.point(PREV, "t1", "up", 40);
    t.point(SLOT, "t1", "flat", 12);
    expect(await t.run()).toEqual({ rising: [], wentFlat: ["t1"] });
    expect(t.events()).toEqual([
      { type: "went_flat", topic_id: "t1", slot: SLOT, at: T, detail: null },
    ]);
  });

  test("no event for a topic that was already flat, still up, or an echo", async () => {
    const t = setup();
    t.point(PREV, "flat", "flat", 10);
    t.point(SLOT, "flat", "flat", 10);
    t.point(PREV, "up", "up", 10);
    t.point(SLOT, "up", "up", 10);
    t.point(PREV, "echo", "echo", 10);
    t.point(SLOT, "echo", "echo", 10);
    t.point(SLOT, "new", "flat", 10);
    expect(await t.run()).toEqual({ rising: [], wentFlat: [] });
    expect(t.events()).toEqual([]);
  });

  test("a wave that goes flat again later gets a second event in that run", async () => {
    const t = setup();
    t.point(DAY_BEFORE, "t1", "up", 40);
    t.point(DAY_BEFORE_PREV, "t1", "flat", 30);
    t.point("20261118T0300", "t1", "up", 50);
    t.point(PREV, "t1", "up", 20);
    t.point(SLOT, "t1", "flat", 10);
    await t.run(DAY_BEFORE_PREV);
    await t.run();
    expect(t.events().map((e) => [e.type, e.slot])).toEqual([
      ["went_flat", DAY_BEFORE_PREV],
      ["went_flat", SLOT],
    ]);
  });
});

describe("rising (issue 676: new participants)", () => {
  test("crossing the line writes wave_rising with from, to and the momentum", async () => {
    const t = setup();
    risingWave(t, "t1", 2);
    expect(await t.run()).toEqual({ rising: ["t1"], wentFlat: [] });
    const [event] = t.events();
    expect(event).toMatchObject({ type: "wave_rising", topic_id: "t1", slot: SLOT, at: T });
    expect(JSON.parse(event?.detail ?? "null")).toEqual({
      from: 100,
      to: 160,
      newParticipants: 2,
      hours: 6,
    });
  });

  test("a wave already at the line at the previous run is not counted again", async () => {
    const t = setup();
    risingWave(t, "t1", 3, 2);
    expect(await t.run()).toEqual({ rising: [], wentFlat: [] });
    expect(t.events()).toEqual([]);
  });

  test("below the line: no event, however much the height grew", async () => {
    const t = setup();
    t.point(DAY_BEFORE, "t1", "up", 10, 0);
    t.point(PREV, "t1", "up", 10, 0);
    t.point(SLOT, "t1", "up", 1_000, 1);
    expect(await t.run()).toEqual({ rising: [], wentFlat: [] });
  });

  test("the line comes from settings (risingNewParticipants); risingPercent24h writes nothing", async () => {
    const t = setup();
    risingWave(t, "t1", 2);
    await changeSettings(t.orm, NOW, { risingNewParticipants: 3 });
    expect(await t.run()).toEqual({ rising: [], wentFlat: [] });
    await changeSettings(t.orm, NOW, { risingNewParticipants: 1 });
    // 1 at PREV already reaches a line of 1, so the wave did not cross now.
    expect(await t.run()).toEqual({ rising: [], wentFlat: [] });
    await changeSettings(t.orm, NOW, { risingNewParticipants: 2, risingPercent24h: 1 });
    expect(await t.run()).toEqual({ rising: ["t1"], wentFlat: [] });
  });

  test("a previous point that was not up, or has no momentum, counts as below the line", async () => {
    const t = setup();
    t.point(PREV, "flat", "flat", 200, null);
    t.point(SLOT, "flat", "up", 200, 2);
    t.point(PREV, "old", "up", 200, null);
    t.point(SLOT, "old", "up", 200, 2);
    // A first point: no previous one.
    t.point(SLOT, "first", "up", 50, 2);
    expect(await t.run()).toEqual({ rising: ["first", "flat", "old"], wentFlat: [] });
    // No base 24 hours ago: from is null.
    expect(JSON.parse(t.events()[0]?.detail ?? "null")).toMatchObject({ from: null });
  });

  test("a point that is not up never rises", async () => {
    const t = setup();
    t.point(SLOT, "e", "echo", 50, 5);
    t.point(SLOT, "f", "flat", 50, 5);
    expect(await t.run()).toEqual({ rising: [], wentFlat: [] });
  });

  test("only topics with a point in this slot are looked at", async () => {
    const t = setup();
    risingWave(t, "t1", 2);
    t.sqlite.run("DELETE FROM wave_points WHERE slot = ?1", [SLOT]);
    expect(await t.run()).toEqual({ rising: [], wentFlat: [] });
  });
});

describe("idempotent", () => {
  test("a rerun writes nothing new and returns the same output", async () => {
    const t = setup();
    risingWave(t, "r", 2);
    t.point(PREV, "f", "up", 40);
    t.point(SLOT, "f", "flat", 12);
    const first = await t.run();
    const rows = t.events();
    expect(rows).toHaveLength(2);
    expect(await t.run()).toEqual(first);
    expect(t.events()).toEqual(rows);
  });

  test("never writes wave_formed: the commit step does (#34)", async () => {
    const t = setup();
    t.sqlite.run(
      "INSERT INTO topics (id, slug, name, state, created_at) VALUES ('t1', 't1', 't1', 'echo', 0)",
    );
    attended(t.sqlite, "t1");
    for (const [id, group] of [
      ["e1", "hn"],
      ["e2", "lobsters"],
      ["e3", "github"],
    ]) {
      t.sqlite.run(
        `INSERT INTO echoes (id, url, group_id, title, first_seen_at, first_slot, topic_id)
         VALUES (?1, ?2, ?3, 't', ?4, ?5, 't1')`,
        [id as string, `https://x.test/${id}`, group as string, T, SLOT],
      );
    }
    await computeStep().run(t.ctx());
    expect(t.sqlite.query("SELECT state FROM topics").get()).toEqual({ state: "up" });
    expect(await t.run()).toEqual({ rising: [], wentFlat: [] });
    expect(t.events()).toEqual([]);
  });
});

describe("after compute", () => {
  test("a wave compute turns flat gets its went_flat event", async () => {
    const t = setup();
    const formed = T - 10 * DAY;
    t.sqlite.run(
      `INSERT INTO topics (id, slug, name, state, created_at, formed_at)
       VALUES ('t1', 't1', 't1', 'up', 0, ?1)`,
      [formed],
    );
    t.sqlite.run(
      `INSERT INTO echoes (id, url, group_id, title, first_seen_at, first_slot, topic_id)
       VALUES ('e1', 'https://x.test/e1', 'hn', 't', ?1, ?2, 't1')`,
      [formed, DAY_BEFORE],
    );
    t.point(PREV, "t1", "up", 5);
    await computeStep().run(t.ctx());
    expect(await t.run()).toEqual({ rising: [], wentFlat: ["t1"] });
  });
});

describe("rising with radar (ADR 0038, section 7)", () => {
  const ev = (t: ReturnType<typeof setup>, slot: string, id: string, rising: boolean) =>
    t.sqlite.run(
      `INSERT INTO event_points (slot, topic_id, state, early, heat, peak_heat, wave_at,
         first_seen_at, lead_hours, to_wave_hours, momentum, rising, participants, revision)
       VALUES (?1, ?2, 'wave', 50, 100, 100, 0, 0, NULL, NULL, 2, ?3, 4, 1)`,
      [slot, id, rising ? 1 : 0],
    );

  test("a wave rises when radar's rising turns true, whatever v2's momentum says", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW - 1, { waveAlgorithm: "radar" });
    // turns: not rising before, rising now; v2's momentum would not cross.
    risingWave(t, "turns", 0, 0);
    ev(t, PREV, "turns", false);
    ev(t, SLOT, "turns", true);
    // stays: rising before and now, so no new event; v2's momentum would cross.
    risingWave(t, "stays", 5);
    ev(t, PREV, "stays", true);
    ev(t, SLOT, "stays", true);
    expect(await t.run()).toEqual({ rising: ["turns"], wentFlat: [] });
  });
});
