/** The desk's topic corrections (#77) on an in-memory database. */
import { describe, expect, test } from "bun:test";
import { slotStart } from "@bd/core";
import { drizzleOver } from "@bd/db";
import type { DeskEditor } from "@bd/ports";
import { computeStep } from "../src/core/compute.ts";
import { createDeskActions } from "../src/core/desk.ts";
import { changeSettings } from "../src/core/settings.ts";
import { attended, migratedDatabase, NOW, SLOT } from "./helpers.ts";

const DAY = 86_400_000;
const T = slotStart(SLOT);
const who: DeskEditor = { id: "a@example.org", method: "access" };

function setup() {
  const { sqlite, db } = migratedDatabase({ waveAlgorithm: "v2" });
  let now = NOW;
  const desk = createDeskActions(db, { now: () => now });
  const topic = (
    id: string,
    o: { state?: string; formedAt?: number | null; wentFlatAt?: number | null } = {},
  ) => {
    sqlite.run(
      `INSERT INTO topics (id, slug, name, state, created_at, formed_at, went_flat_at)
       VALUES (?1, ?1, 'name ' || ?1, ?2, 0, ?3, ?4)`,
      [id, o.state ?? "echo", o.formedAt ?? null, o.wentFlatAt ?? null],
    );
    attended(sqlite, id);
  };
  const echo = (id: string, topicId: string | null, group: string, seenAt = T - 3_600_000) =>
    sqlite.run(
      `INSERT INTO echoes (id, url, group_id, title, first_seen_at, first_slot, topic_id)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
      [id, `https://x.test/${id}`, group, `Title of ${id}`, seenAt, SLOT, topicId],
    );
  /** A finished compute step for SLOT, so corrections recount it. */
  const computed = () =>
    sqlite.run(
      `INSERT INTO run_steps (slot, step, status, attempts, output, finished_at)
       VALUES (?1, 'compute', 'done', 1, '{}', ?2)`,
      [SLOT, NOW],
    );
  const all = <R>(q: string, ...p: (string | number | null)[]) => sqlite.query(q).all(...p) as R[];
  const get = <R>(q: string, ...p: (string | number | null)[]) => sqlite.query(q).get(...p) as R;
  const counts = () =>
    get<{ edits: number; audit: number }>(
      "SELECT (SELECT COUNT(*) FROM topic_edits) AS edits, (SELECT COUNT(*) FROM desk_audit) AS audit",
    );
  return {
    sqlite,
    db,
    desk,
    topic,
    echo,
    computed,
    all,
    get,
    counts,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe("merge (#77)", () => {
  test("moves every echo, redirects the slug, keeps the earlier formation, audits", async () => {
    const w = setup();
    w.topic("a", { state: "up", formedAt: T - DAY });
    w.topic("b", { state: "up", formedAt: T - 2 * DAY });
    w.echo("e1", "a", "g1");
    w.echo("e2", "b", "g2");
    w.echo("e3", "b", "g3");
    w.sqlite.run(
      "INSERT INTO topic_aliases (topic_id, alias, created_at) VALUES ('b', 'old b', 0)",
    );
    expect(await w.desk.mergeTopics(who, { from: "b", into: "a" })).toEqual({
      kind: "ok",
      topicId: "a",
      slug: "a",
    });
    expect(w.all<{ id: string }>("SELECT id FROM echoes WHERE topic_id = 'a' ORDER BY id")).toEqual(
      [{ id: "e1" }, { id: "e2" }, { id: "e3" }],
    );
    expect(
      w.get("SELECT merged_into AS into_, merged_at AS at FROM topics WHERE id = 'b'"),
    ).toEqual({ into_: "a", at: NOW });
    expect(w.get("SELECT formed_at AS f, state FROM topics WHERE id = 'a'")).toEqual({
      f: T - 2 * DAY,
      state: "up",
    });
    expect(
      w.all(
        "SELECT kind, topic_id, other_topic_id, echo_id, editor, at FROM topic_edits ORDER BY echo_id",
      ),
    ).toEqual([
      { kind: "merge", topic_id: "a", other_topic_id: "b", echo_id: "e2", editor: who.id, at: NOW },
      { kind: "merge", topic_id: "a", other_topic_id: "b", echo_id: "e3", editor: who.id, at: NOW },
    ]);
    expect(w.all("SELECT editor, method, action, detail FROM desk_audit")).toEqual([
      {
        editor: who.id,
        method: "access",
        action: "topic_merge",
        detail: JSON.stringify({ from: "b", into: "a", echoes: 2 }),
      },
    ]);
    expect(
      w.all<{ alias: string }>(
        "SELECT alias FROM topic_aliases WHERE topic_id = 'a' ORDER BY alias",
      ),
    ).toEqual([{ alias: "name b" }, { alias: "old b" }]);
  });

  test("a topic with no echoes still leaves one row in the trail", async () => {
    const w = setup();
    w.topic("a");
    w.topic("b");
    expect((await w.desk.mergeTopics(who, { from: "b", into: "a" })).kind).toBe("ok");
    expect(w.all("SELECT echo_id FROM topic_edits")).toEqual([{ echo_id: null }]);
  });

  test("refusals write nothing", async () => {
    const w = setup();
    w.topic("a");
    w.topic("b");
    w.echo("e1", "b", "g1");
    expect(await w.desk.mergeTopics(who, { from: "a", into: "a" })).toEqual({ kind: "invalid" });
    expect(await w.desk.mergeTopics(who, { from: "", into: "a" })).toEqual({ kind: "invalid" });
    expect(await w.desk.mergeTopics(who, { from: "x", into: "a" })).toEqual({ kind: "unknown" });
    await w.desk.mergeTopics(who, { from: "b", into: "a" });
    const before = w.counts();
    // b is merged away now: it can be neither side again.
    expect(await w.desk.mergeTopics(who, { from: "b", into: "a" })).toEqual({ kind: "unknown" });
    expect(await w.desk.mergeTopics(who, { from: "a", into: "b" })).toEqual({ kind: "unknown" });
    expect(w.counts()).toEqual(before);
  });

  test("recounts the latest computed run: the survivor's point counts every echo", async () => {
    const w = setup();
    w.topic("a");
    w.topic("b");
    w.echo("e1", "a", "g1");
    w.echo("e2", "a", "g2");
    w.echo("e3", "b", "g3");
    w.computed();
    w.sqlite.run(
      `INSERT INTO wave_points (slot, topic_id, state, height, rank, source_count, echo_count)
       VALUES (?1, 'a', 'echo', 1, NULL, 2, 2), (?1, 'b', 'echo', 1, NULL, 1, 1)`,
      [SLOT],
    );
    await w.desk.mergeTopics(who, { from: "b", into: "a" });
    expect(
      w.all(
        "SELECT topic_id, state, rank, source_count, echo_count FROM wave_points WHERE slot = ?",
        SLOT,
      ),
    ).toEqual([{ topic_id: "a", state: "up", rank: 1, source_count: 3, echo_count: 3 }]);
    expect(w.get("SELECT state, formed_at AS f FROM topics WHERE id = 'a'")).toEqual({
      state: "up",
      f: T,
    });
  });
});

describe("recount settings (#77, #75)", () => {
  test("a settings change saved after the run does not reach that run's points", async () => {
    const w = setup();
    const orm = drizzleOver(w.db);
    w.topic("w", { state: "up", formedAt: T - DAY });
    w.echo("w1", "w", "g1");
    w.echo("w2", "w", "g2");
    w.echo("w3", "w", "g3");
    w.topic("a");
    w.topic("b");
    w.echo("a1", "a", "g4");
    w.echo("b1", "b", "g5");
    // The run: compute for SLOT with the settings of the time, then its step row.
    await computeStep().run({ slot: SLOT, db: orm, now: () => NOW, outputs: new Map() });
    w.computed();
    const point = () =>
      w.get("SELECT height, rank FROM wave_points WHERE slot = ? AND topic_id = 'w'", SLOT);
    const before = point();
    // Saved after the run: it takes effect from the next run (#75).
    w.advance(60_000);
    await changeSettings(orm, NOW + 60_000, { heightScale: 500, waveThreshold: 4 });
    w.advance(60_000);
    expect((await w.desk.reassignEcho(who, { echoId: "a1", topicId: "b" })).kind).toBe("ok");
    expect(point()).toEqual(before);
    expect(w.get("SELECT state FROM topics WHERE id = 'w'")).toEqual({ state: "up" });
  });
});

describe("split (#77)", () => {
  test("moves the echoes to a new topic named after the first, audits", async () => {
    const w = setup();
    w.topic("a", { state: "up", formedAt: T - DAY });
    w.echo("e1", "a", "g1", T - 3 * 3_600_000);
    w.echo("e2", "a", "g2", T - 2 * 3_600_000);
    w.echo("e3", "a", "g3", T - 1 * 3_600_000);
    const r = await w.desk.splitTopic(who, { topicId: "a", echoIds: ["e3", "e2"] });
    if (r.kind !== "ok") throw new Error(`split refused: ${r.kind}`);
    expect(r.slug).toBe("title-of-e2");
    expect(w.get("SELECT name, state, formed_at AS f FROM topics WHERE id = ?", r.topicId)).toEqual(
      { name: "Title of e2", state: "echo", f: null },
    );
    expect(w.all("SELECT id FROM echoes WHERE topic_id = ? ORDER BY id", r.topicId)).toEqual([
      { id: "e2" },
      { id: "e3" },
    ]);
    expect(
      w.all("SELECT kind, topic_id, other_topic_id, echo_id FROM topic_edits ORDER BY echo_id"),
    ).toEqual([
      { kind: "split", topic_id: "a", other_topic_id: r.topicId, echo_id: "e2" },
      { kind: "split", topic_id: "a", other_topic_id: r.topicId, echo_id: "e3" },
    ]);
    expect(w.all("SELECT action FROM desk_audit")).toEqual([{ action: "topic_split" }]);
    // The topic split from stays a wave: a wave is never an echo topic again.
    expect(w.get("SELECT state FROM topics WHERE id = 'a'")).toEqual({ state: "up" });
  });

  test("a given name names it", async () => {
    const w = setup();
    w.topic("a");
    w.echo("e1", "a", "g1");
    w.echo("e2", "a", "g2");
    const r = await w.desk.splitTopic(who, { topicId: "a", echoIds: ["e2"], name: "Other story" });
    expect(r.kind === "ok" && r.slug).toBe("other-story");
  });

  test("refuses every echo, a foreign echo or none, and writes nothing", async () => {
    const w = setup();
    w.topic("a");
    w.topic("b");
    w.echo("e1", "a", "g1");
    w.echo("e2", "a", "g2");
    w.echo("e3", "b", "g3");
    const before = w.counts();
    for (const echoIds of [["e1", "e2"], ["e3"], ["e1", "e3"], []]) {
      expect(await w.desk.splitTopic(who, { topicId: "a", echoIds })).toEqual({ kind: "invalid" });
    }
    expect(await w.desk.splitTopic(who, { topicId: "x", echoIds: ["e1"] })).toEqual({
      kind: "unknown",
    });
    expect(w.counts()).toEqual(before);
    expect(w.get("SELECT COUNT(*) AS n FROM topics")).toEqual({ n: 2 });
  });
});

describe("rename (#77)", () => {
  test("sets the name, keeps the slug, keeps the old name as an alias, audits", async () => {
    const w = setup();
    w.topic("a");
    expect(await w.desk.renameTopic(who, { topicId: "a", name: "  New name " })).toEqual({
      kind: "ok",
      topicId: "a",
      slug: "a",
    });
    expect(w.get("SELECT slug, name FROM topics WHERE id = 'a'")).toEqual({
      slug: "a",
      name: "New name",
    });
    expect(w.all("SELECT alias FROM topic_aliases WHERE topic_id = 'a'")).toEqual([
      { alias: "name a" },
    ]);
    expect(w.all("SELECT kind, topic_id, detail, editor FROM topic_edits")).toEqual([
      {
        kind: "rename",
        topic_id: "a",
        detail: JSON.stringify({ from: "name a", to: "New name" }),
        editor: who.id,
      },
    ]);
    expect(w.all("SELECT action FROM desk_audit")).toEqual([{ action: "topic_rename" }]);
  });

  test("refuses an empty or unchanged name", async () => {
    const w = setup();
    w.topic("a");
    expect(await w.desk.renameTopic(who, { topicId: "a", name: " " })).toEqual({ kind: "invalid" });
    expect(await w.desk.renameTopic(who, { topicId: "a", name: "name a" })).toEqual({
      kind: "invalid",
    });
    expect(w.counts()).toEqual({ edits: 0, audit: 0 });
  });
});

describe("reassign (#77)", () => {
  test("moves the echo, names the topic it left, audits", async () => {
    const w = setup();
    w.topic("a");
    w.topic("b");
    w.echo("e1", "a", "g1");
    w.echo("e2", null, "g2");
    w.advance(60_000);
    expect(await w.desk.reassignEcho(who, { echoId: "e1", topicId: "b" })).toEqual({
      kind: "ok",
      topicId: "b",
      slug: "b",
    });
    await w.desk.reassignEcho(who, { echoId: "e2", topicId: "b" });
    expect(w.all("SELECT id, topic_id FROM echoes ORDER BY id")).toEqual([
      { id: "e1", topic_id: "b" },
      { id: "e2", topic_id: "b" },
    ]);
    expect(w.all("SELECT kind, topic_id, other_topic_id, echo_id, at FROM topic_edits")).toEqual([
      { kind: "reassign", topic_id: "b", other_topic_id: "a", echo_id: "e1", at: NOW + 60_000 },
      { kind: "reassign", topic_id: "b", other_topic_id: null, echo_id: "e2", at: NOW + 60_000 },
    ]);
    expect(w.all("SELECT action FROM desk_audit")).toEqual([
      { action: "topic_reassign" },
      { action: "topic_reassign" },
    ]);
  });

  test("an echo topic left empty after a slot it skipped gets a point with its new counts (#449)", async () => {
    const w = setup();
    w.topic("a");
    w.topic("b");
    w.echo("e1", "a", "g1");
    const step = (slot: string, now: number) =>
      computeStep().run({ slot, db: drizzleOver(w.db), now: () => now, outputs: new Map() });
    await step(SLOT, NOW);
    // The next run: `a` has the same counts, so compute gives it no point there.
    const next = "20261119T0600";
    await step(next, NOW + 3_600_000);
    w.sqlite.run(
      `INSERT INTO run_steps (slot, step, status, attempts, output, finished_at)
       VALUES (?1, 'compute', 'done', 1, '{}', ?2)`,
      [next, NOW + 3_600_000],
    );
    expect(w.all("SELECT slot FROM wave_points WHERE topic_id = 'a'")).toEqual([{ slot: SLOT }]);

    w.advance(2 * 3_600_000);
    await w.desk.reassignEcho(who, { echoId: "e1", topicId: "b" });
    const latest = (id: string) =>
      w.get<{ slot: string; source_count: number; echo_count: number }>(
        `SELECT slot, source_count, echo_count FROM wave_points WHERE topic_id = ?1
         ORDER BY slot DESC LIMIT 1`,
        id,
      );
    expect(latest("a")).toEqual({ slot: next, source_count: 0, echo_count: 0 });
    expect(latest("b")).toEqual({ slot: next, source_count: 1, echo_count: 1 });
  });

  test("a recount never forms a wave from stale echoes, nor touches a flat one (#449)", async () => {
    const w = setup();
    const old = T - 18 * DAY;
    // Two echo topics whose echoes are all 18 days old: 2 sources and 1.
    w.topic("a");
    w.echo("a1", "a", "g1", old);
    w.echo("a2", "a", "g2", old);
    w.topic("b");
    w.echo("b1", "b", "g3", old);
    // A flat wave, gone flat long ago.
    w.topic("f", { state: "flat", formedAt: old, wentFlatAt: old + 7 * DAY });
    w.echo("f1", "f", "g1", old);
    w.echo("f2", "f", "g2", old);
    w.echo("f3", "f", "g3", old);
    w.echo("f4", "f", "g4", old);
    w.computed();
    await w.desk.mergeTopics(who, { from: "b", into: "a" });
    await w.desk.reassignEcho(who, { echoId: "f4", topicId: "a" });
    expect(
      w.all("SELECT id, state, formed_at FROM topics WHERE id IN ('a', 'f') ORDER BY id"),
    ).toEqual([
      { id: "a", state: "echo", formed_at: null },
      { id: "f", state: "flat", formed_at: old },
    ]);
    // `a` gets a point with its new counts, still an echo; `f` gets none.
    expect(
      w.all("SELECT topic_id, state, source_count, echo_count FROM wave_points ORDER BY topic_id"),
    ).toEqual([{ topic_id: "a", state: "echo", source_count: 4, echo_count: 4 }]);
    expect(w.all("SELECT type FROM events")).toEqual([]);
  });

  test("refuses its own topic, an unknown echo or topic, and writes nothing", async () => {
    const w = setup();
    w.topic("a");
    w.echo("e1", "a", "g1");
    expect(await w.desk.reassignEcho(who, { echoId: "e1", topicId: "a" })).toEqual({
      kind: "invalid",
    });
    expect(await w.desk.reassignEcho(who, { echoId: "zz", topicId: "a" })).toEqual({
      kind: "unknown",
    });
    expect(await w.desk.reassignEcho(who, { echoId: "e1", topicId: "zz" })).toEqual({
      kind: "unknown",
    });
    expect(w.counts()).toEqual({ edits: 0, audit: 0 });
  });
});

describe("imported topics (ADR 0029)", () => {
  /** `old` is imported and flat with one echo; `live` is a run's topic with one echo. */
  function imported() {
    const w = setup();
    w.topic("old", { state: "flat", formedAt: T - 10 * DAY, wentFlatAt: T - DAY });
    w.sqlite.run("UPDATE topics SET imported_from = 'pre-1.0' WHERE id = 'old'");
    w.echo("o1", "old", "g1");
    w.echo("o2", "old", "g2");
    w.topic("live");
    w.echo("l1", "live", "g1");
    w.computed();
    const rows = () => [
      w.all("SELECT id, state, formed_at, went_flat_at, merged_into FROM topics ORDER BY id"),
      w.all("SELECT id, topic_id FROM echoes ORDER BY id"),
      w.counts(),
    ];
    return { w, rows };
  }

  test("merge refuses an imported topic on either side, and writes nothing", async () => {
    const { w, rows } = imported();
    const before = rows();
    const invalid = { kind: "invalid" } as const;
    expect(await w.desk.mergeTopics(who, { from: "live", into: "old" })).toEqual(invalid);
    expect(await w.desk.mergeTopics(who, { from: "old", into: "live" })).toEqual(invalid);
    expect(rows()).toEqual(before);
  });

  test("split refuses an imported topic, and writes nothing", async () => {
    const { w, rows } = imported();
    const before = rows();
    expect(await w.desk.splitTopic(who, { topicId: "old", echoIds: ["o1"] })).toEqual({
      kind: "invalid",
    });
    expect(rows()).toEqual(before);
  });

  test("reassign refuses an echo into or out of an imported topic, and writes nothing", async () => {
    const { w, rows } = imported();
    const before = rows();
    const invalid = { kind: "invalid" } as const;
    expect(await w.desk.reassignEcho(who, { echoId: "l1", topicId: "old" })).toEqual(invalid);
    expect(await w.desk.reassignEcho(who, { echoId: "o1", topicId: "live" })).toEqual(invalid);
    expect(rows()).toEqual(before);
  });
});

describe("hide a topic's news image (ADR 0031, section 6)", () => {
  test("hiding and showing again are new rows, each audited; nothing is edited", async () => {
    const w = setup();
    w.topic("a");
    const ok = { kind: "ok" as const, topicId: "a", slug: "a" };
    expect(await w.desk.setTopicImage(who, { topicId: "a", hidden: true })).toEqual(ok);
    w.advance(60_000);
    expect(await w.desk.setTopicImage(who, { topicId: "a", hidden: false })).toEqual(ok);
    expect(w.all("SELECT topic_id, hidden, editor, at FROM image_hides ORDER BY id")).toEqual([
      { topic_id: "a", hidden: 1, editor: who.id, at: NOW },
      { topic_id: "a", hidden: 0, editor: who.id, at: NOW + 60_000 },
    ]);
    expect(w.all("SELECT action FROM desk_audit ORDER BY id")).toEqual([
      { action: "topic_image_hide" },
      { action: "topic_image_show" },
    ]);
  });

  test("refuses a change to what already holds, an unknown topic, a bad request", async () => {
    const w = setup();
    w.topic("a");
    expect(await w.desk.setTopicImage(who, { topicId: "a", hidden: false })).toEqual({
      kind: "invalid",
    });
    expect(await w.desk.setTopicImage(who, { topicId: "nope", hidden: true })).toEqual({
      kind: "unknown",
    });
    expect(
      await w.desk.setTopicImage(who, { topicId: "a", hidden: "yes" as unknown as boolean }),
    ).toEqual({ kind: "invalid" });
    expect(w.get("SELECT COUNT(*) AS n FROM image_hides")).toEqual({ n: 0 });
    expect(w.counts()).toEqual({ edits: 0, audit: 0 });
  });
});
