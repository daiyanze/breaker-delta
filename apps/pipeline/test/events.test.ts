/** radar's event model in the compute step, shadow mode (ADR 0038). */
import { describe, expect, test } from "bun:test";
import { slotStart } from "@bd/core";
import { drizzleOver } from "@bd/db";
import { type ComputeOutput, computeStep } from "../src/core/compute.ts";
import type { StepContext } from "../src/core/runner.ts";
import { changeSettings } from "../src/core/settings.ts";
import { attended, migratedDatabase, NOW, SLOT } from "./helpers.ts";

const HOUR = 3_600_000;
const T = slotStart(SLOT);
const NEXT = "20261119T0600";
const LATER = "20261126T0500";
/** Three quiet days after SLOT: ebbing, not yet closed. */
const EBB = "20261121T0500";

function setup() {
  const { db, sqlite } = migratedDatabase({ waveAlgorithm: "v2" });
  const orm = drizzleOver(db);
  const ctx = (slot = SLOT, now = NOW): StepContext => ({
    slot,
    db: orm,
    now: () => now,
    outputs: new Map(),
  });
  const run = async (slot = SLOT) =>
    (await computeStep().run(ctx(slot, slotStart(slot) + 60_000))) as ComputeOutput;
  const topic = (id: string, attention: number | null = 80) => {
    sqlite.run(
      "INSERT INTO topics (id, slug, name, state, created_at) VALUES (?1, ?1, ?1, 'echo', 0)",
      [id],
    );
    if (attention !== null) attended(sqlite, id, attention);
  };
  /** An echo of a real fetch group, with its own host, so each is its own participant. */
  const echo = (
    id: string,
    topicId: string,
    group: string,
    host: string,
    seenAt: number,
    o: { slot?: string; scope?: string; text?: string } = {},
  ) => {
    sqlite.run(
      `INSERT INTO echoes (id, url, group_id, title, excerpt, first_seen_at, first_slot, topic_id, scope)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`,
      [
        id,
        `https://${host}.test/${id}`,
        group,
        `invented title ${id} ${host}`,
        o.text ?? `invented words ${id} ${host} ${group}`,
        seenAt,
        o.slot ?? SLOT,
        topicId,
        o.scope ?? null,
      ],
    );
  };
  const rows = (slot = SLOT) =>
    sqlite
      .query(
        "SELECT topic_id, state, participants, revision FROM event_points WHERE slot = ?1 ORDER BY topic_id",
      )
      .all(slot);
  const stored = () => sqlite.query("SELECT id, state, event_state FROM topics ORDER BY id").all();
  return { sqlite, orm, run, topic, echo, rows, stored };
}

/** A lab's post, a forum thread and a press report: three participants, one of them diffusion. */
function wave(t: ReturnType<typeof setup>, id: string) {
  t.topic(id);
  t.echo(`${id}a`, id, "official_blogs", "lab", T - 3 * HOUR);
  t.echo(`${id}b`, id, "hackernews", "news", T - 2 * HOUR);
  t.echo(`${id}c`, id, "tech_media", "press", T - HOUR);
}

describe("shadow mode (waveAlgorithm v2)", () => {
  test("radar's result is written to event_points and topics.event_state", async () => {
    const t = setup();
    wave(t, "w");
    const out = await t.run();
    expect(out.events).toEqual({
      topics: 1,
      states: { echo: 0, resonance: 0, wave: 1, ebb: 0, closed: 0 },
      written: 1,
    });
    expect(t.rows()).toEqual([{ topic_id: "w", state: "wave", participants: 3, revision: 1 }]);
    expect(t.stored()).toEqual([{ id: "w", state: "up", event_state: "wave" }]);
  });

  test("echoes scanned after the slot started count: radar's now is the slot's latest sighting", async () => {
    const t = setup();
    t.topic("w");
    t.echo("wa", "w", "official_blogs", "lab", T + 10 * 60_000);
    t.echo("wb", "w", "hackernews", "news", T + 11 * 60_000);
    t.echo("wc", "w", "tech_media", "press", T + 12 * 60_000);
    await t.run();
    expect(t.rows()).toEqual([{ topic_id: "w", state: "wave", participants: 3, revision: 1 }]);
  });

  test("a retried slot writes the same rows", async () => {
    const t = setup();
    wave(t, "w");
    await t.run();
    const all = () => t.sqlite.query("SELECT * FROM event_points ORDER BY slot, topic_id").all();
    const first = all();
    const again = await t.run();
    expect(again.events).toMatchObject({ topics: 1, written: 1 });
    expect(all()).toEqual(first);
  });

  test("first-hand participants alone make a resonance, not a wave; v2 calls it up", async () => {
    const t = setup();
    t.topic("r");
    t.echo("r1", "r", "official_blogs", "lab", T - 3 * HOUR);
    t.echo("r2", "r", "hackernews", "news", T - 2 * HOUR);
    t.echo("r3", "r", "github", "repo", T - HOUR);
    await t.run();
    expect(t.rows()).toEqual([{ topic_id: "r", state: "resonance", participants: 3, revision: 1 }]);
    expect(t.stored()).toEqual([{ id: "r", state: "up", event_state: "resonance" }]);
  });

  test("with no attention round the event waits at echo (the gate)", async () => {
    const t = setup();
    t.topic("g", null);
    t.echo("g1", "g", "official_blogs", "lab", T - 3 * HOUR);
    t.echo("g2", "g", "hackernews", "news", T - 2 * HOUR);
    t.echo("g3", "g", "tech_media", "press", T - HOUR);
    await t.run();
    expect(t.rows()).toEqual([{ topic_id: "g", state: "echo", participants: 3, revision: 1 }]);
  });

  test("an off-scope echo is left out of the event", async () => {
    const t = setup();
    t.topic("s");
    t.echo("s1", "s", "official_blogs", "lab", T - 3 * HOUR);
    t.echo("s2", "s", "hackernews", "news", T - 2 * HOUR);
    t.echo("s3", "s", "tech_media", "press", T - HOUR, { scope: "block" });
    await t.run();
    expect(t.rows()).toEqual([{ topic_id: "s", state: "resonance", participants: 2, revision: 1 }]);
  });

  test("a wire reprint counts for the wire, not as a participant of its own (rule 5)", async () => {
    const t = setup();
    t.topic("p");
    t.echo("p1", "p", "official_blogs", "lab", T - 3 * HOUR);
    t.echo("p2", "p", "tech_media", "press", T - 2 * HOUR, { text: "(Reuters) invented one" });
    t.echo("p3", "p", "google_news", "paper", T - HOUR, { text: "(Reuters) invented two" });
    await t.run();
    // Two participants, the lab and Reuters: short of a wave.
    expect(t.rows()).toEqual([{ topic_id: "p", state: "echo", participants: 2, revision: 1 }]);
  });

  test("an echo whose revision did not move gets no new row; a wave gets one each slot", async () => {
    const t = setup();
    wave(t, "w");
    t.topic("e");
    t.echo("e1", "e", "hackernews", "news", T - HOUR);
    await t.run();
    await t.run(NEXT);
    expect(t.rows(NEXT)).toEqual([{ topic_id: "w", state: "wave", participants: 3, revision: 1 }]);
  });

  test("a wave quiet for a week is closed, then leaves the live set", async () => {
    const t = setup();
    wave(t, "w");
    await t.run();
    const out = await t.run(LATER);
    expect(t.rows(LATER)).toEqual([
      { topic_id: "w", state: "closed", participants: 3, revision: 2 },
    ]);
    expect(out.events).toMatchObject({ topics: 1 });
    const after = await t.run("20261126T0600");
    expect(after.events).toMatchObject({ topics: 0, written: 0 });
  });

  test("v2's points do not change: radar writes no wave_points row", async () => {
    const t = setup();
    t.topic("e");
    // Five days old: outside v2's calmAfterDays (4), inside radar's closeDays (7).
    t.echo("e1", "e", "hackernews", "news", T - 5 * 24 * HOUR, { slot: "20261114T0500" });
    await t.run();
    expect(t.sqlite.query("SELECT count(*) AS n FROM wave_points").get()).toEqual({ n: 0 });
    expect(t.rows()).toEqual([{ topic_id: "e", state: "echo", participants: 1, revision: 1 }]);
  });

  test("radarParams a radar key overrides; an unknown key is reported and v2 still runs", async () => {
    const t = setup();
    wave(t, "w");
    await changeSettings(t.orm, NOW, { radarParams: { waveParticipants: 4 } });
    await t.run();
    // Three participants are short of four: no wave.
    expect(t.rows()).toEqual([{ topic_id: "w", state: "echo", participants: 3, revision: 1 }]);
    await changeSettings(t.orm, NOW, { radarParams: { notARadarKey: 1 } });
    const out = await t.run(NEXT);
    expect(out.events).toEqual({ error: expect.stringContaining("notARadarKey") });
    expect(out.up).toBe(1);
  });
});

describe("after the switch (waveAlgorithm radar, ADR 0038, section 6)", () => {
  async function radar() {
    const t = setup();
    await changeSettings(t.orm, NOW - 1, { waveAlgorithm: "radar" });
    const points = (slot = SLOT) =>
      t.sqlite
        .query(
          "SELECT topic_id, state, height, rank, source_count FROM wave_points WHERE slot = ?1 ORDER BY topic_id",
        )
        .all(slot);
    const dates = () =>
      t.sqlite.query("SELECT id, state, formed_at, went_flat_at FROM topics ORDER BY id").all();
    return { ...t, points, dates };
  }

  test("radar decides: wave_points and topics.state carry radar's states, heat and heat rank", async () => {
    const t = await radar();
    wave(t, "w");
    t.topic("r");
    t.echo("r1", "r", "official_blogs", "lab2", T - 3 * HOUR);
    t.echo("r2", "r", "hackernews", "news2", T - 2 * HOUR);
    t.echo("r3", "r", "github", "repo2", T - HOUR);
    const out = await t.run();
    expect(out.up).toBe(1);
    expect(out.formed).toEqual(["w"]);
    const heat = t.sqlite
      .query("SELECT heat FROM event_points WHERE topic_id = 'w' AND slot = ?1")
      .get(SLOT) as { heat: number };
    // v2 would call the resonance up; radar keeps it an echo on the board.
    expect(t.points()).toEqual([
      { topic_id: "r", state: "echo", height: expect.any(Number), rank: null, source_count: 3 },
      { topic_id: "w", state: "up", height: heat.heat, rank: 1, source_count: 3 },
    ]);
    expect(t.stored()).toEqual([
      { id: "r", state: "echo", event_state: "resonance" },
      { id: "w", state: "up", event_state: "wave" },
    ]);
  });

  test("a retried slot writes the same rows and returns the same output", async () => {
    const t = await radar();
    wave(t, "w");
    const all = () => [
      t.sqlite.query("SELECT * FROM wave_points ORDER BY slot, topic_id").all(),
      t.sqlite.query("SELECT * FROM event_points ORDER BY slot, topic_id").all(),
      t.dates(),
    ];
    const first = await t.run();
    const rows = all();
    expect(await t.run()).toEqual(first);
    expect(all()).toEqual(rows);
  });

  test("an ebbing wave goes flat once: went_flat_at is when it first left the board", async () => {
    const t = await radar();
    wave(t, "w");
    await t.run();
    const out = await t.run(EBB);
    expect(t.rows(EBB)).toMatchObject([{ topic_id: "w", state: "ebb" }]);
    expect(out.wentFlat).toEqual(["w"]);
    expect(t.points(EBB)).toMatchObject([{ topic_id: "w", state: "flat", rank: null }]);
    expect(t.dates()).toEqual([
      { id: "w", state: "flat", formed_at: expect.any(Number), went_flat_at: slotStart(EBB) },
    ]);
  });

  test("a v2 wave radar does not evaluate leaves the board at the switch", async () => {
    const t = await radar();
    t.topic("old");
    t.sqlite.run(
      "UPDATE topics SET state = 'up', formed_at = 1, event_state = 'closed' WHERE id = 'old'",
    );
    const out = await t.run();
    expect(out.up).toBe(0);
    expect(t.points()).toEqual([
      { topic_id: "old", state: "flat", height: 0, rank: null, source_count: 0 },
    ]);
    expect(t.dates()).toEqual([
      { id: "old", state: "flat", formed_at: 1, went_flat_at: slotStart(SLOT) },
    ]);
    // A retry gives it the same point.
    await t.run();
    expect(t.points()).toHaveLength(1);
  });
});
