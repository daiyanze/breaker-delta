import { describe, expect, test } from "bun:test";
import { createDeskActions } from "../src/core/desk.ts";
import { migratedDatabase, NOW } from "./helpers.ts";

const HOUR = 60 * 60 * 1000;

function setup() {
  const { sqlite, db } = migratedDatabase();
  const desk = createDeskActions(db, { now: () => NOW });
  const run = (q: string, ...p: (string | number | null)[]) => sqlite.query(q).run(...p);
  run("DELETE FROM source_groups");
  run(
    "INSERT INTO source_groups (id, name, layer, enabled, min_interval_minutes) VALUES ('hn', 'Hacker News', 1, 1, 60), ('x', 'X accounts', 1, 0, 180)",
  );
  run(
    "INSERT INTO topics (id, slug, name, state, created_at, formed_at) VALUES ('t1', 'banks-offline', 'banks offline', 'up', ?1, ?1), ('t2', 'banks-old', 'old banks', 'echo', ?1, NULL)",
    NOW - 10 * HOUR,
  );
  run("UPDATE topics SET merged_into = 't1', merged_at = ? WHERE id = 't2'", NOW - HOUR);
  for (const [id, group, seen] of [
    ["e1", "hn", NOW - 9 * HOUR],
    ["e2", "x", NOW - 8 * HOUR],
  ] as const) {
    run(
      "INSERT INTO echoes (id, url, group_id, title, lang, first_seen_at, first_slot, topic_id) VALUES (?, ?, ?, ?, 'en', ?, 's1', 't1')",
      id,
      `https://example.org/${id}`,
      group,
      `Echo ${id}`,
      seen,
    );
  }
  run(
    "INSERT INTO wave_points (slot, topic_id, state, height, rank, source_count, echo_count) VALUES ('s1', 't1', 'up', 5, 1, 2, 2)",
  );
  for (const [id, version, at] of [
    ["sum1", 1, NOW - 7 * HOUR],
    ["sum2", 2, NOW - 6 * HOUR],
  ] as const) {
    run(
      "INSERT INTO summaries (id, topic_id, version, status, reason, writer, slot, created_at) VALUES (?, 't1', ?, 'published', 'formed', 'fake', 's1', ?)",
      id,
      version,
      at,
    );
    run(
      "INSERT INTO summary_texts (summary_id, lang, title, body) VALUES (?, 'en', ?, 'Body.')",
      id,
      `Banks go offline v${version}`,
    );
  }
  run(
    "INSERT INTO topic_edits (kind, topic_id, other_topic_id, echo_id, detail, editor, at) VALUES ('merge', 't1', 't2', 'e2', NULL, 'ed@example.org', ?)",
    NOW - HOUR,
  );
  run(
    "INSERT INTO runs (slot, status, started_at, finished_at) VALUES ('s1', 'done', ?, ?), ('s2', 'failed', ?, NULL)",
    NOW - 9 * HOUR,
    NOW - 9 * HOUR + 60_000,
    NOW - 8 * HOUR,
  );
  run(
    "INSERT INTO scan_results (slot, group_id, ok, item_count) VALUES ('s1', 'hn', 1, 4), ('s1', 'x', 0, 0)",
  );
  for (const [task, outcome, fallback] of [
    ["assign", "ok", 0],
    ["summarize", "ok", 0],
    ["summarize", "ok", 1],
    ["summarize", "invalid", 0],
    ["summarize", "error", 0],
    ["summarize", "error", 0],
  ] as const) {
    run(
      "INSERT INTO model_calls (slot, task, provider, model, outcome, fallback, at) VALUES ('s1', ?, 'p', 'm', ?, ?, ?)",
      task,
      outcome,
      fallback,
      NOW - 9 * HOUR,
    );
  }
  run(
    "INSERT INTO run_steps (slot, step, status, attempts, output, finished_at) VALUES ('s1', 'summarize', 'done', 1, ?, ?)",
    JSON.stringify({ drafted: [], failed: ["t1", "t2"], queued: ["t3"] }),
    NOW - 9 * HOUR,
  );
  const audits = () =>
    (sqlite.query("SELECT COUNT(*) AS n FROM desk_audit").get() as { n: number }).n;
  return { desk, run, audits };
}

describe("the desk tabs' reads (#140)", () => {
  test("source groups come by name with their switch and interval", async () => {
    const { desk } = setup();
    expect(await desk.sourceGroups()).toEqual([
      { id: "hn", name: "Hacker News", enabled: true, minIntervalMinutes: 60 },
      { id: "x", name: "X accounts", enabled: false, minIntervalMinutes: 180 },
    ]);
  });

  test("a slug finds its topic, an old slug the topic it was merged into, a word its title", async () => {
    const { desk } = setup();
    const [found] = await desk.findTopics("banks-offline");
    expect(found).toMatchObject({
      id: "t1",
      slug: "banks-offline",
      state: "up",
      titles: [{ lang: "en", text: "Banks go offline v2" }],
      echoCount: 2,
      sourceCount: 2,
      edits: [{ kind: "merge", at: NOW - HOUR, editor: "ed@example.org" }],
    });
    expect(found?.echoes.map((e) => [e.id, e.group])).toEqual([
      ["e2", "X accounts"],
      ["e1", "Hacker News"],
    ]);
    expect((await desk.findTopics("banks-old")).map((x) => x.id)).toEqual(["t1"]);
    expect((await desk.findTopics("offline v2")).map((x) => x.id)).toEqual(["t1"]);
    expect(await desk.findTopics("  ")).toEqual([]);
    expect(await desk.findTopics("100%_")).toEqual([]);
  });

  test("a search ignores ASCII case and takes a query longer than D1's 50-byte LIKE limit", async () => {
    const { desk } = setup();
    expect((await desk.findTopics("OFFLINE V2")).map((x) => x.id)).toEqual(["t1"]);
    expect(await desk.findTopics("x".repeat(80))).toEqual([]);
  });

  test("summaries are each topic's latest published version, marked when retracted", async () => {
    const { desk, run } = setup();
    expect(await desk.summaries()).toMatchObject([
      { id: "sum2", topicId: "t1", slug: "banks-offline", version: 2, withdrawn: false },
    ]);
    run(
      "INSERT INTO corrections (id, summary_id, kind, editor, at) VALUES ('c1', 'sum2', 'withdrawal', 'ed', ?)",
      NOW,
    );
    expect((await desk.summaries())[0]?.withdrawn).toBe(true);
  });

  test("scans are the latest runs, newest first, with what each scanned, called and wrote", async () => {
    const { desk } = setup();
    expect(await desk.scans()).toEqual([
      {
        slot: "s2",
        status: "failed",
        startedAt: NOW - 8 * HOUR,
        finishedAt: null,
        retries: 0,
        retriedAt: null,
        retriedBy: null,
        retryable: true,
        retrying: false,
        retryFailed: null,
        groups: 0,
        failed: [],
        newEchoes: 0,
        summaries: 0,
        models: [],
        summarize: null,
      },
      {
        slot: "s1",
        status: "done",
        startedAt: NOW - 9 * HOUR,
        finishedAt: NOW - 9 * HOUR + 60_000,
        retries: 0,
        retriedAt: null,
        retriedBy: null,
        retryable: false,
        retrying: false,
        retryFailed: null,
        groups: 2,
        failed: ["X accounts"],
        newEchoes: 2,
        summaries: 2,
        models: [
          { task: "assign", ok: 1, invalid: 0, error: 0, fallbacks: 0 },
          { task: "summarize", ok: 2, invalid: 1, error: 2, fallbacks: 1 },
        ],
        summarize: { failed: 2, queued: 1, noChain: 0 },
      },
    ]);
  });

  test("reading writes no audit row", async () => {
    const { desk, audits } = setup();
    await Promise.all([
      desk.sourceGroups(),
      desk.findTopics("banks"),
      desk.summaries(),
      desk.scans(),
    ]);
    expect(audits()).toBe(0);
  });
});
