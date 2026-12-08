/** Deleting topics never summarized from the desk (#460), on an in-memory database. */
import { describe, expect, test } from "bun:test";
import { drizzleOver } from "@bd/db";
import type { DeskEditor, PurgeRequest, SiteCache } from "@bd/ports";
import { createDeskActions } from "../src/core/desk.ts";
import { changeSettings } from "../src/core/settings.ts";
import { d1Limited, migratedDatabase, NOW } from "./helpers.ts";

const DAY = 86_400_000;
const editor: DeskEditor = { id: "a@example.org", method: "access" };

function setup(site?: SiteCache) {
  const { sqlite, db: plain } = migratedDatabase();
  /** Runs once, just before the next batch: what changes between the checks and the deletion. */
  let beforeBatch: (() => void) | null = null;
  // Refuses what D1 refuses (lessons L39, L40).
  const limited = d1Limited(plain);
  const db = {
    ...limited,
    batch: (statements: Parameters<typeof limited.batch>[0]) => {
      const hook = beforeBatch;
      beforeBatch = null;
      hook?.();
      return limited.batch(statements);
    },
  };
  let now = NOW;
  const desk = createDeskActions(db, { now: () => now }, site);
  const all = <T>(q: string) => sqlite.query(q).all() as T[];
  /** A topic created `daysAgo` days back; `wave` makes it a wave that formed then. */
  const topic = (id: string, daysAgo: number, wave = false) =>
    sqlite.run(
      `INSERT INTO topics (id, slug, name, state, created_at, formed_at)
       VALUES (?1, ?1, ?1, ?2, ?3, ?4)`,
      [id, wave ? "flat" : "echo", NOW - daysAgo * DAY, wave ? NOW - daysAgo * DAY : null],
    );
  /** An echo of `topicId` first seen `daysAgo` days back, from `group`. */
  const echo = (id: string, topicId: string, daysAgo: number, group = "g") =>
    sqlite.run(
      `INSERT INTO echoes (id, url, group_id, title, first_seen_at, first_slot, topic_id)
       VALUES (?1, ?2, ?3, 't', ?4, 's', ?5)`,
      [id, `https://x.test/${id}`, group, NOW - daysAgo * DAY, topicId],
    );
  const ids = (table: string, column = "id") =>
    all<Record<string, string>>(`SELECT ${column} AS v FROM ${table} ORDER BY ${column}`).map(
      (r) => r.v,
    );
  return {
    sqlite,
    orm: drizzleOver(db),
    desk,
    topic,
    echo,
    ids,
    audit: () =>
      all<{ editor: string; action: string; detail: string }>(
        "SELECT editor, action, detail FROM desk_audit ORDER BY id",
      ),
    advance: (ms: number) => (now += ms),
    before: (hook: () => void) => {
      beforeBatch = hook;
    },
  };
}

describe("what may be deleted", () => {
  test("a never-wave topic and a wave without a summary may; anything summarized, predicted, edited or merged into may not", async () => {
    const t = setup();
    for (const id of [
      "echo",
      "wave",
      "summed",
      "predicted",
      "edited",
      "target",
      "merged",
      "cited",
    ]) {
      t.topic(id, 40, id === "wave" || id === "summed");
    }
    t.sqlite.run(
      `INSERT INTO summaries (id, topic_id, status, reason, writer, slot, created_at)
       VALUES ('s', 'summed', 'discarded', 'formed', 'w', 's1', 0)`,
    );
    t.sqlite.run(
      `INSERT INTO predictions (id, topic_id, summary_id, lang, criterion, hash, registered_at, due_at)
       VALUES ('p', 'predicted', 's', 'en', 'c', 'h', 0, 0)`,
    );
    t.sqlite.run(
      "INSERT INTO topic_edits (kind, topic_id, editor, at) VALUES ('rename', 'edited', 'e', 0)",
    );
    t.sqlite.run("UPDATE topics SET merged_into = 'target' WHERE id = 'merged'");
    t.echo("ec", "cited", 40);
    t.sqlite.run("INSERT INTO summary_evidence (summary_id, echo_id) VALUES ('other', 'ec')");
    const found = await t.desk.findDeletable({ filter: { quietDays: 1, kind: "both" } });
    expect(found.topics.map((x) => x.id).sort()).toEqual(["echo", "wave"]);
    expect(found.topics.find((x) => x.id === "wave")?.wave).toBe(true);
  });

  test("a wave that rose and went flat with no summary may, and those events go with it", async () => {
    const t = setup();
    t.topic("w", 40, true);
    t.sqlite.run(
      "INSERT INTO events (type, topic_id, slot, at) VALUES ('wave_rising', 'w', 's1', 0), ('went_flat', 'w', 's2', 0)",
    );
    const out = await t.desk.deleteTopics(editor, { topicIds: ["w"] });
    expect(out).toEqual({ kind: "ok", topics: 1, echoes: 0, more: 0, purged: true });
    expect(t.ids("events")).toEqual([]);
  });

  test("a topic with a summary event may not", async () => {
    const t = setup();
    t.topic("w", 40, true);
    t.sqlite.run(
      "INSERT INTO events (type, topic_id, slot, at) VALUES ('wave_formed', 'w', 's1', 0)",
    );
    expect(await t.desk.deleteTopics(editor, { topicIds: ["w"] })).toEqual({ kind: "none" });
    expect(t.ids("topics")).toEqual(["w"]);
  });

  test("findTopics says which found topics may be deleted", async () => {
    const t = setup();
    t.topic("quiet-one", 40);
    t.topic("quiet-two", 40);
    t.sqlite.run(
      "INSERT INTO topic_edits (kind, topic_id, editor, at) VALUES ('rename', 'quiet-two', 'e', 0)",
    );
    const found = await t.desk.findTopics("quiet");
    expect(found.map((x) => [x.id, x.deletable]).sort()).toEqual([
      ["quiet-one", true],
      ["quiet-two", false],
    ]);
  });
});

describe("the filter", () => {
  test("quiet days count from the latest echo sighting, heat record or creation", async () => {
    const t = setup();
    t.topic("old", 100);
    t.echo("e1", "old", 100);
    t.topic("seen", 100);
    t.echo("e2", "seen", 100);
    t.sqlite.run(
      "INSERT INTO echo_metrics (echo_id, slot, heat, seen_at) VALUES ('e2', 's', 1, ?1)",
      [NOW - 5 * DAY],
    );
    t.topic("fresh-echo", 100);
    t.echo("e3", "fresh-echo", 5);
    t.topic("new", 5);
    const found = await t.desk.findDeletable({ filter: { quietDays: 30, kind: "both" } });
    expect(found.topics.map((x) => x.id)).toEqual(["old"]);
    expect(found).toMatchObject({ total: 1, echoes: 1 });
  });

  test("kind picks never-wave topics or waves without a summary", async () => {
    const t = setup();
    t.topic("e", 40);
    t.topic("w", 40, true);
    const of = async (kind: "echo" | "wave" | "both") =>
      (await t.desk.findDeletable({ filter: { quietDays: 1, kind } })).topics.map((x) => x.id);
    expect(await of("echo")).toEqual(["e"]);
    expect(await of("wave")).toEqual(["w"]);
    expect((await of("both")).sort()).toEqual(["e", "w"]);
  });

  test("a group takes only topics every echo of which is that group's", async () => {
    const t = setup();
    t.topic("only-a", 40);
    t.echo("a1", "only-a", 40, "a");
    t.topic("mixed", 40);
    t.echo("a2", "mixed", 40, "a");
    t.echo("b1", "mixed", 40, "b");
    t.topic("empty", 40);
    const found = await t.desk.findDeletable({
      filter: { quietDays: 1, kind: "both", groupId: "a" },
    });
    expect(found.topics.map((x) => x.id)).toEqual(["only-a"]);
  });

  test("a filter over the limit deletes the longest quiet first and says how many still match", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW, { deskDeleteTopicsMax: 2 });
    for (const [id, days] of [
      ["a", 50],
      ["b", 60],
      ["c", 70],
    ] as const) {
      t.topic(id, days);
    }
    const out = await t.desk.deleteTopics(editor, { filter: { quietDays: 1, kind: "both" } });
    expect(out).toEqual({ kind: "ok", topics: 2, echoes: 0, more: 1, purged: true });
    expect(t.ids("topics")).toEqual(["a"]);
  });
});

describe("deleting", () => {
  test("removes the topic's echoes, heat, points, aliases and the topic, and nothing else", async () => {
    const t = setup();
    t.topic("gone", 40);
    t.echo("e1", "gone", 40);
    t.echo("e2", "gone", 40);
    t.topic("kept", 40);
    t.echo("e3", "kept", 40);
    t.sqlite.run(
      "INSERT INTO echo_metrics (echo_id, slot, heat, seen_at) VALUES ('e1', 's', 1, 0), ('e3', 's', 1, 0)",
    );
    t.sqlite.run(
      `INSERT INTO wave_points (slot, topic_id, state, height, source_count, echo_count)
       VALUES ('s1', 'gone', 'echo', 1, 1, 2), ('s1', 'kept', 'echo', 1, 1, 1)`,
    );
    t.sqlite.run(
      "INSERT INTO topic_aliases (topic_id, alias, created_at) VALUES ('gone', 'g', 0), ('kept', 'k', 0)",
    );
    const out = await t.desk.deleteTopics(editor, { topicIds: ["gone"] });
    expect(out).toEqual({ kind: "ok", topics: 1, echoes: 2, more: 0, purged: true });
    expect(t.ids("topics")).toEqual(["kept"]);
    expect(t.ids("echoes")).toEqual(["e3"]);
    expect(t.ids("echo_metrics", "echo_id")).toEqual(["e3"]);
    expect(t.ids("wave_points", "topic_id")).toEqual(["kept"]);
    expect(t.ids("topic_aliases", "topic_id")).toEqual(["kept"]);
  });

  test("removes a deleted wave's summarize jobs (ADR 0025), and no other topic's", async () => {
    const t = setup();
    t.topic("gone", 40, true);
    t.topic("kept", 40, true);
    for (const [id, topic, status] of [
      ["j1", "gone", "pending"],
      ["j2", "gone", "failed"],
      ["j3", "kept", "pending"],
    ] as const) {
      t.sqlite.run(
        `INSERT INTO model_jobs (id, task, topic_id, reason, created_slot, status, created_at)
         VALUES (?1, 'summarize', ?2, 'formed', 's1', ?3, 0)`,
        [id, topic, status],
      );
    }
    await t.desk.deleteTopics(editor, { topicIds: ["gone"] });
    expect(t.ids("model_jobs")).toEqual(["j3"]);
  });

  test("is audited with the topic ids and echo count, and purges the site's pages", async () => {
    const purges: PurgeRequest[] = [];
    const t = setup({
      purge: async (r) => {
        purges.push(r);
        return { purged: 1 };
      },
    });
    t.topic("gone", 40);
    t.echo("e1", "gone", 40);
    await t.desk.deleteTopics(editor, { filter: { quietDays: 30, kind: "echo" } });
    const [row] = t.audit();
    expect(row?.editor).toBe(editor.id);
    expect(row?.action).toBe("topics_deleted");
    const detail = JSON.parse(row?.detail ?? "{}");
    expect(detail).toMatchObject({
      choice: { filter: { quietDays: 30, kind: "echo" } },
      topicIds: ["gone"],
      echoes: 1,
    });
    expect(purges.map((p) => p.topicIds)).toEqual([["gone"]]);
  });

  test("a site that cannot be told still deletes, and says so", async () => {
    const t = setup({
      purge: async () => {
        throw new Error("down");
      },
    });
    t.topic("gone", 40);
    const out = await t.desk.deleteTopics(editor, { topicIds: ["gone"] });
    expect(out).toMatchObject({ kind: "ok", topics: 1, purged: false });
  });

  test("is refused while a run holds its lease, and allowed once the lease has run out", async () => {
    const t = setup();
    t.topic("gone", 40);
    t.sqlite.run(
      "INSERT INTO runs (slot, status, started_at, lease_until) VALUES ('s', 'running', 0, ?1)",
      [NOW + 60_000],
    );
    expect(await t.desk.deleteTopics(editor, { topicIds: ["gone"] })).toEqual({ kind: "running" });
    expect(t.ids("topics")).toEqual(["gone"]);
    expect(t.audit()).toEqual([]);
    t.advance(120_000);
    expect(await t.desk.deleteTopics(editor, { topicIds: ["gone"] })).toMatchObject({ kind: "ok" });
  });

  test("malformed choices and choices over the limit are refused; unknown ids find nothing", async () => {
    const t = setup();
    t.topic("x", 40);
    const bad: unknown[] = [
      {},
      { topicIds: [] },
      { topicIds: [1] },
      { topicIds: Array.from({ length: 501 }, (_, k) => `t${k}`) },
      { filter: { quietDays: 0, kind: "both" } },
      { filter: { quietDays: 1.5, kind: "both" } },
      { filter: { quietDays: 1, kind: "all" } },
      { filter: { quietDays: 1, kind: "both", groupId: "" } },
    ];
    for (const choice of bad) {
      expect(await t.desk.deleteTopics(editor, choice as never)).toEqual({ kind: "invalid" });
    }
    expect(await t.desk.deleteTopics(editor, { topicIds: ["nope"] })).toEqual({ kind: "none" });
    expect(t.ids("topics")).toEqual(["x"]);
    expect(t.audit()).toEqual([]);
  });
});

describe("between the checks and the batch (#463 review)", () => {
  test("a run that starts just before the batch leaves everything, audit row included", async () => {
    const t = setup();
    t.topic("gone", 40);
    t.echo("e1", "gone", 40);
    t.before(() =>
      t.sqlite.run(
        "INSERT INTO runs (slot, status, started_at, lease_until) VALUES ('s', 'running', 0, ?1)",
        [NOW + 60_000],
      ),
    );
    expect(await t.desk.deleteTopics(editor, { topicIds: ["gone"] })).toEqual({ kind: "running" });
    expect(t.ids("topics")).toEqual(["gone"]);
    expect(t.ids("echoes")).toEqual(["e1"]);
    expect(t.audit()).toEqual([]);
  });

  test("a topic that gains a summary just before the batch is left whole, and the audit says so", async () => {
    const t = setup();
    t.topic("kept", 40);
    t.echo("e1", "kept", 40);
    t.topic("gone", 40);
    t.echo("e2", "gone", 40);
    t.before(() =>
      t.sqlite.run(
        `INSERT INTO summaries (id, topic_id, status, reason, writer, slot, created_at)
         VALUES ('s', 'kept', 'discarded', 'formed', 'w', 's1', 0)`,
      ),
    );
    const out = await t.desk.deleteTopics(editor, { topicIds: ["kept", "gone"] });
    expect(out).toEqual({ kind: "ok", topics: 1, echoes: 1, more: 0, purged: true });
    expect(t.ids("topics")).toEqual(["kept"]);
    expect(t.ids("echoes")).toEqual(["e1"]);
    const detail = JSON.parse(t.audit()[0]?.detail ?? "{}");
    expect(detail).toMatchObject({ topicIds: ["gone"], echoes: 1 });
  });

  test("when every topic gains a summary just before the batch, nothing is deleted", async () => {
    const t = setup();
    t.topic("kept", 40);
    t.before(() =>
      t.sqlite.run(
        `INSERT INTO summaries (id, topic_id, status, reason, writer, slot, created_at)
         VALUES ('s', 'kept', 'discarded', 'formed', 'w', 's1', 0)`,
      ),
    );
    expect(await t.desk.deleteTopics(editor, { topicIds: ["kept"] })).toEqual({ kind: "none" });
    expect(t.ids("topics")).toEqual(["kept"]);
  });

  test("the current slot's run blocks even with its lease run out; an earlier slot's does not", async () => {
    const t = setup();
    t.topic("gone", 40);
    // The current slot (hourly) is 20261119T0500; its run stalled, lease expired.
    t.sqlite.run(
      "INSERT INTO runs (slot, status, started_at, lease_until) VALUES ('20261119T0500', 'running', 0, 1)",
    );
    expect(await t.desk.deleteTopics(editor, { topicIds: ["gone"] })).toEqual({ kind: "running" });
    t.sqlite.run("UPDATE runs SET slot = '20261119T0400'");
    expect(await t.desk.deleteTopics(editor, { topicIds: ["gone"] })).toMatchObject({ kind: "ok" });
  });

  test("findTopics marks deletable topics even when the deletion limit is lower than what it found", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW, { deskDeleteTopicsMax: 1 });
    t.topic("quiet-one", 40);
    t.topic("quiet-two", 40);
    const found = await t.desk.findTopics("quiet");
    expect(found.map((x) => x.deletable)).toEqual([true, true]);
  });
});
