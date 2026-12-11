/** The retention step (M1-22, #38) on an in-memory database and fake blobs. */
import { describe, expect, test } from "bun:test";
import { drizzleOver } from "@bd/db";
import type { Blobs } from "@bd/ports";
import { type IngestOutput, ingestStep } from "../src/core/ingest.ts";
import { type RetentionOutput, retentionStep } from "../src/core/retention.ts";
import type { StepContext } from "../src/core/runner.ts";
import { type RawScan, rawKey, type ScanOutput } from "../src/core/scan.ts";
import { changeSettings, readSettings } from "../src/core/settings.ts";
import { type Adapter, ParseError, type SourceItem } from "../src/sources/adapter.ts";
import { compoundTerms, d1Limited, migratedDatabase, NOW, SLOT } from "./helpers.ts";

const DAY = 86_400_000;

function memoryBlobs() {
  const store = new Map<string, string>();
  const blobs: Blobs = {
    async get(key) {
      const v = store.get(key);
      return v === undefined ? null : new TextEncoder().encode(v);
    },
    async put(key, body) {
      store.set(key, typeof body === "string" ? body : new TextDecoder().decode(body));
    },
    async delete(key) {
      store.delete(key);
    },
    async list(prefix) {
      return [...store.keys()].filter((k) => k.startsWith(prefix)).sort();
    },
  };
  return { blobs, store };
}

function setup() {
  const { db: plain, sqlite } = migratedDatabase();
  // Refuses what D1 refuses (lessons L39, L40).
  const db = d1Limited(plain);
  /** Every write statement the step sends, and the size of each batch. */
  const writes: string[] = [];
  const batches: number[] = [];
  const orm = drizzleOver({
    ...db,
    run: (q, ...params) => {
      writes.push(q);
      return db.run(q, ...params);
    },
    batch: (statements) => {
      batches.push(statements.length);
      for (const st of statements) writes.push(st.sql);
      return db.batch(statements);
    },
  });
  const { blobs, store } = memoryBlobs();
  const ctx = (now = NOW): StepContext => ({
    slot: SLOT,
    db: orm,
    now: () => now,
    outputs: new Map(),
  });
  const run = async (now = NOW) => {
    // The first settings read stores the defaults; count only the step's own writes.
    await readSettings(orm, now);
    writes.length = 0;
    batches.length = 0;
    return (await retentionStep({ blobs }).run(ctx(now))) as RetentionOutput;
  };

  /** An echo first seen `daysAgo` days before NOW, optionally in a topic. */
  const echo = (id: string, daysAgo: number, topicId: string | null = null) =>
    sqlite.run(
      `INSERT INTO echoes (id, url, group_id, title, first_seen_at, first_slot, topic_id)
       VALUES (?1, ?2, 'g', 't', ?3, 's', ?4)`,
      [id, `https://x.test/${id}`, NOW - daysAgo * DAY, topicId],
    );
  const heat = (echoId: string, slot: string, daysAgo: number) =>
    sqlite.run("INSERT INTO echo_metrics (echo_id, slot, heat, seen_at) VALUES (?1, ?2, 1, ?3)", [
      echoId,
      slot,
      NOW - daysAgo * DAY,
    ]);
  const topic = (id: string, state = "echo", formedAt: number | null = null) =>
    sqlite.run(
      "INSERT INTO topics (id, slug, name, state, created_at, formed_at) VALUES (?1, ?1, ?1, ?2, 0, ?3)",
      [id, state, formedAt],
    );
  const ids = () =>
    (sqlite.query("SELECT id FROM echoes ORDER BY id").all() as { id: string }[]).map((r) => r.id);
  const metricRows = () =>
    sqlite.query("SELECT echo_id, slot FROM echo_metrics ORDER BY echo_id, slot").all();
  return { sqlite, orm, blobs, store, run, echo, heat, topic, ids, metricRows, writes, batches };
}

describe("echoes", () => {
  test("an unassigned echo last seen over 30 days ago is removed with its heat", async () => {
    const t = setup();
    t.echo("old", 31);
    t.heat("old", "s1", 31);
    t.echo("young", 29);
    t.heat("young", "s2", 29);
    const out = await t.run();
    expect(out.echoesRemoved).toBe(1);
    expect(t.ids()).toEqual(["young"]);
    expect(t.metricRows()).toEqual([{ echo_id: "young", slot: "s2" }]);
  });

  test("the window is measured from the last time a source listed the echo", async () => {
    const t = setup();
    t.echo("still-listed", 60);
    t.heat("still-listed", "s1", 60);
    t.heat("still-listed", "s2", 10);
    await t.run();
    expect(t.ids()).toEqual(["still-listed"]);
  });

  test("exactly 30 days is kept; the boundary is strict", async () => {
    const t = setup();
    t.echo("edge", 30);
    await t.run();
    expect(t.ids()).toEqual(["edge"]);
  });

  test("a sighting exactly at the cutoff keeps the echo", async () => {
    const t = setup();
    t.echo("edge", 40);
    t.heat("edge", "s1", 30);
    await t.run();
    expect(t.ids()).toEqual(["edge"]);
  });

  test("an echo of a topic that is not a wave is removed", async () => {
    const t = setup();
    t.topic("quiet");
    t.echo("old", 40, "quiet");
    await t.run();
    expect(t.ids()).toEqual([]);
  });

  test("echoes of wave topics are never removed, however old", async () => {
    const t = setup();
    t.topic("up", "up", NOW - 90 * DAY);
    t.topic("flat", "flat", NOW - 90 * DAY);
    t.echo("in-up", 400, "up");
    t.echo("in-flat", 400, "flat");
    const out = await t.run();
    expect(out.echoesRemoved).toBe(0);
    expect(t.ids()).toEqual(["in-flat", "in-up"]);
  });

  test("a topic whose state is up or flat counts as a wave without formed_at", async () => {
    const t = setup();
    t.topic("up", "up");
    t.topic("flat", "flat");
    t.echo("in-up", 400, "up");
    t.echo("in-flat", 400, "flat");
    await t.run();
    expect(t.ids()).toEqual(["in-flat", "in-up"]);
  });

  test("a topic that formed once counts as a wave, whatever its state says", async () => {
    const t = setup();
    t.topic("formed", "echo", NOW - 90 * DAY);
    t.echo("a", 400, "formed");
    await t.run();
    expect(t.ids()).toEqual(["a"]);
  });

  test("an imported topic and its echoes are kept, with no wave point (ADR 0029)", async () => {
    const t = setup();
    t.topic("old", "flat", NOW - 60 * DAY);
    t.sqlite.run("UPDATE topics SET imported_from = 'pre-1.0' WHERE id = 'old'");
    t.echo("o1", 60, "old");
    await t.run();
    expect(t.ids()).toEqual(["o1"]);
    expect(t.sqlite.query("SELECT id FROM topics").all()).toEqual([{ id: "old" }]);
  });

  test("a topic with a wave point as up or flat counts as a wave", async () => {
    const t = setup();
    t.topic("pointed");
    t.sqlite.run(
      `INSERT INTO wave_points (slot, topic_id, state, height, source_count, echo_count)
       VALUES ('s1', 'pointed', 'flat', 1, 3, 3)`,
    );
    t.topic("only-echo-points");
    t.sqlite.run(
      `INSERT INTO wave_points (slot, topic_id, state, height, source_count, echo_count)
       VALUES ('s1', 'only-echo-points', 'echo', 1, 1, 1)`,
    );
    t.topic("pointed-up");
    t.sqlite.run(
      `INSERT INTO wave_points (slot, topic_id, state, height, source_count, echo_count)
       VALUES ('s1', 'pointed-up', 'up', 1, 3, 3)`,
    );
    t.echo("a", 400, "pointed");
    t.echo("b", 400, "only-echo-points");
    t.echo("c", 400, "pointed-up");
    await t.run();
    expect(t.ids()).toEqual(["a", "c"]);
  });

  test("a topic with a wave_formed event counts as a wave", async () => {
    const t = setup();
    t.topic("evented");
    t.sqlite.run(
      "INSERT INTO events (type, topic_id, slot, at) VALUES ('wave_formed', 'evented', 's1', 0)",
    );
    t.echo("a", 400, "evented");
    await t.run();
    expect(t.ids()).toEqual(["a"]);
  });

  test("an echo a summary cites is kept", async () => {
    const t = setup();
    t.echo("cited", 400);
    t.sqlite.run("INSERT INTO summary_evidence (summary_id, echo_id) VALUES ('sum1', 'cited')");
    await t.run();
    expect(t.ids()).toEqual(["cited"]);
  });

  test("an echo a topic edit names is kept (merged or moved echoes)", async () => {
    const t = setup();
    t.topic("quiet");
    t.echo("moved", 400, "quiet");
    t.sqlite.run(
      `INSERT INTO topic_edits (kind, topic_id, other_topic_id, echo_id, editor, at)
       VALUES ('reassign', 'quiet', 'was-wave', 'moved', 'pipeline', 0)`,
    );
    await t.run();
    expect(t.ids()).toEqual(["moved"]);
  });

  test("published rows are never touched", async () => {
    const t = setup();
    t.topic("quiet");
    t.echo("old", 400, "quiet");
    t.echo("cited", 400, "quiet");
    t.sqlite.run(
      `INSERT INTO summaries (id, topic_id, version, status, reason, writer, slot, created_at)
       VALUES ('sum1', 'quiet', 1, 'published', 'formed', 'w', 's1', 0)`,
    );
    t.sqlite.run("INSERT INTO summary_evidence (summary_id, echo_id) VALUES ('sum1', 'cited')");
    const tables = [
      "topics",
      "summaries",
      "summary_texts",
      "summary_evidence",
      "events",
      "predictions",
      "verdicts",
      "corrections",
      "correction_texts",
      "wave_points",
      "topic_edits",
    ];
    const counts = () =>
      tables.map(
        (name) => (t.sqlite.query(`SELECT count(*) AS n FROM ${name}`).get() as { n: number }).n,
      );
    const before = counts();
    await t.run();
    expect(t.ids()).toEqual(["cited"]);
    expect(counts()).toEqual(before);
    // Whatever is seeded, the step writes to no table but these two.
    expect(t.writes.length).toBeGreaterThan(0);
    for (const q of t.writes) {
      expect(q).toMatch(/^\s*DELETE FROM (echoes|echo_metrics)\s/);
    }
  });

  test("the window comes from settings", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW, { echoRetentionDays: 7 });
    t.echo("eight", 8);
    t.echo("six", 6);
    await t.run();
    expect(t.ids()).toEqual(["six"]);
  });

  test("running again removes nothing more", async () => {
    const t = setup();
    t.echo("old", 31);
    expect((await t.run()).echoesRemoved).toBe(1);
    expect((await t.run()).echoesRemoved).toBe(0);
  });

  test("many echoes are removed in chunks", async () => {
    const t = setup();
    for (let i = 0; i < 1203; i++) t.echo(`e${String(i).padStart(4, "0")}`, 45);
    t.echo("young", 1);
    const out = await t.run();
    expect(out.echoesRemoved).toBe(1203);
    expect(t.ids()).toEqual(["young"]);
    // 500 ids per statement: three chunks, two deletes each, in one batch.
    expect(t.batches).toEqual([6]);
  });
});

describe("with the real ingest step", () => {
  function adapter(id: string): Adapter {
    return {
      groupId: id,
      format: "json",
      urls: () => [`https://${id}.test/feed`],
      parse(body) {
        const items = JSON.parse(body) as unknown;
        if (!Array.isArray(items)) throw new ParseError(`${id}: expected an array`);
        return items as SourceItem[];
      },
    };
  }
  const url = "https://news.test/story";
  const item: SourceItem = { url, title: "A story", publishedAt: Date.UTC(2026, 9, 1), heat: 1 };

  function withIngest() {
    const t = setup();
    const adapters = { a: adapter("a"), b: adapter("b"), c: adapter("c") };
    const ingest = (slot: string, now: number, fetched: string[]) => {
      for (const groupId of fetched) {
        const raw: RawScan = {
          groupId,
          slot,
          fetchedAt: now,
          responses: [
            {
              url: `https://${groupId}.test/feed`,
              status: 200,
              contentType: "application/json",
              body: JSON.stringify([item]),
            },
          ],
        };
        t.store.set(rawKey(slot, groupId), JSON.stringify(raw));
      }
      const scan: ScanOutput = { fetched, missing: [], notDue: [], noAdapter: [], off: [] };
      return ingestStep({ blobs: t.blobs, adapters }).run({
        slot,
        db: t.orm,
        now: () => now,
        outputs: new Map([["scan", scan]]),
      }) as Promise<IngestOutput>;
    };
    const owner = () =>
      t.sqlite.query("SELECT group_id, topic_id FROM echoes").all() as {
        group_id: string;
        topic_id: string | null;
      }[];
    return { ...t, ingest, owner };
  }

  test("an echo only another group still lists is removed, then created again by the first group to list it", async () => {
    const t = withIngest();
    const old = NOW - 31 * DAY;
    await t.ingest("20261019T0500", old, ["a"]);
    t.topic("quiet");
    t.sqlite.run("UPDATE echoes SET topic_id = 'quiet'");
    // b lists it now; ingest records nothing for b, since a owns the echo.
    expect((await t.ingest(SLOT, NOW, ["b"])).dropped.otherGroup).toBe(1);
    expect((await t.run()).echoesRemoved).toBe(1);
    expect(t.ids()).toEqual([]);
    // Next run, c is read before b: c owns the echo again, with no topic.
    await t.ingest("20261119T0600", NOW + 3_600_000, ["c", "b"]);
    expect(t.owner()).toEqual([{ group_id: "c", topic_id: null }]);
  });

  test("an echo whose title the desk now filters out is removed even while its group lists it", async () => {
    const t = withIngest();
    await t.ingest("20261019T0500", NOW - 31 * DAY, ["a"]);
    await changeSettings(t.orm, NOW, { keywordsExclude: ["story"] });
    expect((await t.ingest(SLOT, NOW, ["a"])).dropped.filtered).toBe(1);
    expect((await t.run()).echoesRemoved).toBe(1);
  });

  test("an echo its own group still lists stays", async () => {
    const t = withIngest();
    await t.ingest("20261019T0500", NOW - 31 * DAY, ["a"]);
    await t.ingest(SLOT, NOW, ["a"]);
    expect((await t.run()).echoesRemoved).toBe(0);
    expect(t.owner()).toEqual([{ group_id: "a", topic_id: null }]);
  });
});

describe("raw responses", () => {
  const slotDaysAgo = (days: number) => {
    const d = new Date(Date.UTC(2026, 10, 19, 5) - days * DAY);
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}00`;
  };

  test("raw responses of slots over 30 days old are removed; newer ones stay", async () => {
    const t = setup();
    const old = slotDaysAgo(31);
    const young = slotDaysAgo(29);
    t.store.set(rawKey(old, "a"), "{}");
    t.store.set(rawKey(old, "b"), "{}");
    t.store.set(rawKey(young, "a"), "{}");
    t.store.set(rawKey(SLOT, "a"), "{}");
    t.store.set("og/card.png", "x");
    const out = await t.run();
    expect(out.rawRemoved).toBe(2);
    expect([...t.store.keys()].sort()).toEqual(
      [rawKey(young, "a"), rawKey(SLOT, "a"), "og/card.png"].sort(),
    );
  });

  test("a slot exactly 30 days old is kept; the boundary is strict", async () => {
    const t = setup();
    t.store.set(rawKey(slotDaysAgo(30), "a"), "{}");
    // The clock at the top of the slot, so the cutoff equals the old slot's start.
    const out = await t.run(Date.UTC(2026, 10, 19, 5));
    expect(out.rawRemoved).toBe(0);
  });

  test("a key under raw/ that is not a slot is left alone", async () => {
    const t = setup();
    t.store.set("raw/notes.txt", "x");
    t.store.set("raw/not-a-slot/a.json", "x");
    const out = await t.run();
    expect(out.rawRemoved).toBe(0);
    expect(t.store.size).toBe(2);
  });

  test("the window comes from settings", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW, { rawRetentionDays: 2 });
    t.store.set(rawKey(slotDaysAgo(3), "a"), "{}");
    t.store.set(rawKey(slotDaysAgo(1), "a"), "{}");
    const out = await t.run();
    expect(out.rawRemoved).toBe(1);
    expect([...t.store.keys()]).toEqual([rawKey(slotDaysAgo(1), "a")]);
  });
});

describe("emptied topics (#459)", () => {
  const topicIds = (t: ReturnType<typeof setup>) =>
    (t.sqlite.query("SELECT id FROM topics ORDER BY id").all() as { id: string }[]).map(
      (r) => r.id,
    );
  const count = (t: ReturnType<typeof setup>, table: string) =>
    (t.sqlite.query(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;

  test("a never-wave topic left with no echo is removed with its points and aliases", async () => {
    const t = setup();
    t.topic("quiet");
    t.echo("old", 40, "quiet");
    t.sqlite.run(
      `INSERT INTO wave_points (slot, topic_id, state, height, source_count, echo_count)
       VALUES ('s1', 'quiet', 'echo', 1, 1, 1)`,
    );
    t.sqlite.run(
      "INSERT INTO topic_aliases (topic_id, alias, created_at) VALUES ('quiet', 'q', 0)",
    );
    const out = await t.run();
    expect(out.topicsRemoved).toBe(1);
    expect(topicIds(t)).toEqual([]);
    expect(count(t, "wave_points")).toBe(0);
    expect(count(t, "topic_aliases")).toBe(0);
  });

  test("a topic that still has an echo stays", async () => {
    const t = setup();
    t.topic("busy");
    t.echo("young", 5, "busy");
    const out = await t.run();
    expect(out.topicsRemoved).toBe(0);
    expect(topicIds(t)).toEqual(["busy"]);
  });

  test("a topic created inside the window stays, even with no echo", async () => {
    const t = setup();
    t.sqlite.run(
      "INSERT INTO topics (id, slug, name, state, created_at) VALUES ('new', 'new', 'new', 'echo', ?1)",
      [NOW - 2 * DAY],
    );
    await t.run();
    expect(topicIds(t)).toEqual(["new"]);
  });

  test("an empty topic that was a wave stays", async () => {
    const t = setup();
    t.topic("formed", "echo", NOW - 90 * DAY);
    t.topic("flat", "flat");
    t.topic("pointed");
    t.sqlite.run(
      `INSERT INTO wave_points (slot, topic_id, state, height, source_count, echo_count)
       VALUES ('s1', 'pointed', 'up', 1, 3, 3)`,
    );
    t.topic("formed-event");
    t.sqlite.run(
      "INSERT INTO events (type, topic_id, slot, at) VALUES ('wave_formed', 'formed-event', 's1', 0)",
    );
    await t.run();
    expect(topicIds(t)).toEqual(["flat", "formed", "formed-event", "pointed"]);
  });

  test("an empty topic one of whose former echoes a summary cites stays (the purge checks again)", async () => {
    const t = setup();
    t.topic("cited");
    // The echo is cited, so retention keeps it; the topic is not empty.
    t.echo("c", 400, "cited");
    t.sqlite.run("INSERT INTO summary_evidence (summary_id, echo_id) VALUES ('s', 'c')");
    await t.run();
    expect(topicIds(t)).toEqual(["cited"]);
    expect(t.ids()).toEqual(["c"]);
  });

  test("an empty topic a summary, event, prediction or edit names, or one merged into, stays", async () => {
    const t = setup();
    for (const id of ["summed", "evented", "predicted", "edited", "other", "target", "merged"]) {
      t.topic(id);
    }
    t.sqlite.run(
      `INSERT INTO summaries (id, topic_id, status, reason, writer, slot, created_at)
       VALUES ('s', 'summed', 'discarded', 'formed', 'w', 's1', 0)`,
    );
    t.sqlite.run(
      "INSERT INTO events (type, topic_id, slot, at) VALUES ('summary_updated', 'evented', 's1', 0)",
    );
    t.sqlite.run(
      `INSERT INTO predictions (id, topic_id, summary_id, lang, criterion, hash, registered_at, due_at)
       VALUES ('p', 'predicted', 's', 'en', 'c', 'h', 0, 0)`,
    );
    t.sqlite.run(
      `INSERT INTO topic_edits (kind, topic_id, other_topic_id, editor, at)
       VALUES ('rename', 'other', 'edited', 'e', 0)`,
    );
    t.sqlite.run("UPDATE topics SET merged_into = 'target' WHERE id = 'merged'");
    const out = await t.run();
    expect(out.topicsRemoved).toBe(0);
    expect(topicIds(t)).toEqual([
      "edited",
      "evented",
      "merged",
      "other",
      "predicted",
      "summed",
      "target",
    ]);
  });
});

describe("run logs (#459)", () => {
  /** The slot `days` days before NOW, at NOW's hour. */
  const slotAgo = (days: number) => {
    const d = new Date(NOW - days * DAY);
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}00`;
  };
  const runRow = (t: ReturnType<typeof setup>, slot: string, status = "done") =>
    t.sqlite.run("INSERT INTO runs (slot, status, started_at) VALUES (?1, ?2, 0)", [slot, status]);
  const stepRow = (t: ReturnType<typeof setup>, slot: string, step: string, status = "done") =>
    t.sqlite.run(
      "INSERT INTO run_steps (slot, step, status, attempts, finished_at) VALUES (?1, ?2, ?3, 1, 0)",
      [slot, step, status],
    );
  const scanRow = (t: ReturnType<typeof setup>, slot: string, group: string, ok: boolean) =>
    t.sqlite.run("INSERT INTO scan_results (slot, group_id, ok) VALUES (?1, ?2, ?3)", [
      slot,
      group,
      ok ? 1 : 0,
    ]);
  const slots = (t: ReturnType<typeof setup>, sql: string) =>
    (t.sqlite.query(sql).all() as { slot: string }[]).map((r) => r.slot);

  test("runs, steps and model calls over 90 days old are removed; newer ones stay", async () => {
    const t = setup();
    for (const days of [100, 91, 89, 1]) {
      runRow(t, slotAgo(days));
      stepRow(t, slotAgo(days), "compute");
      t.sqlite.run(
        `INSERT INTO model_calls (slot, task, provider, model, outcome, at)
         VALUES (?1, 'assign', 'p', 'm', 'ok', 0)`,
        [slotAgo(days)],
      );
    }
    const out = await t.run();
    expect(out.runLogsRemoved).toEqual({ runs: 2, runSteps: 2, scanResults: 0, modelCalls: 2 });
    const kept = [slotAgo(89), slotAgo(1)];
    expect(slots(t, "SELECT slot FROM runs ORDER BY slot")).toEqual(kept);
    expect(slots(t, "SELECT slot FROM run_steps ORDER BY slot")).toEqual(kept);
    expect(slots(t, "SELECT slot FROM model_calls ORDER BY slot")).toEqual(kept);
  });

  test("the window comes from settings, but never under the report window or editionDays", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW, {
      runLogRetentionDays: 2,
      reportWindowDays: 5,
      editionDays: 7,
    });
    for (const days of [8, 6, 1]) runRow(t, slotAgo(days));
    await t.run();
    expect(slots(t, "SELECT slot FROM runs ORDER BY slot")).toEqual([slotAgo(6), slotAgo(1)]);
    await changeSettings(t.orm, NOW, { editionDays: 1, reportWindowDays: 1, trendRuns: 1 });
    await t.run();
    expect(slots(t, "SELECT slot FROM runs ORDER BY slot")).toEqual([slotAgo(1)]);
  });

  test("the report window decides when it is the largest", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW, {
      runLogRetentionDays: 2,
      reportWindowDays: 10,
      editionDays: 1,
      trendRuns: 1,
    });
    for (const days of [12, 9, 1]) runRow(t, slotAgo(days));
    await t.run();
    expect(slots(t, "SELECT slot FROM runs ORDER BY slot")).toEqual([slotAgo(9), slotAgo(1)]);
  });

  test("the oldest edition's trend runs are kept: editionDays plus trendRuns at the interval", async () => {
    const t = setup();
    // 48 runs every 60 minutes reach 2 days before the oldest edition day.
    await changeSettings(t.orm, NOW, {
      runLogRetentionDays: 1,
      reportWindowDays: 1,
      editionDays: 3,
      trendRuns: 48,
      runIntervalMinutes: 60,
    });
    for (const days of [6, 4, 1]) runRow(t, slotAgo(days));
    await t.run();
    expect(slots(t, "SELECT slot FROM runs ORDER BY slot")).toEqual([slotAgo(4), slotAgo(1)]);
  });

  test("the latest finished run and after, a running run and its steps stay, however old", async () => {
    const t = setup();
    runRow(t, slotAgo(200), "running");
    stepRow(t, slotAgo(200), "scan");
    stepRow(t, slotAgo(150), "scan");
    runRow(t, slotAgo(150));
    runRow(t, slotAgo(120));
    runRow(t, slotAgo(110), "failed");
    stepRow(t, slotAgo(1), "scan");
    await t.run();
    expect(slots(t, "SELECT slot FROM runs ORDER BY slot")).toEqual([
      slotAgo(200),
      slotAgo(120),
      slotAgo(110),
    ]);
    expect(slots(t, "SELECT slot FROM run_steps ORDER BY slot")).toEqual([
      slotAgo(200),
      slotAgo(1),
    ]);
  });

  test("each step's latest done row stays, however old", async () => {
    const t = setup();
    stepRow(t, slotAgo(300), "summarize");
    stepRow(t, slotAgo(200), "summarize");
    stepRow(t, slotAgo(150), "summarize", "failed");
    stepRow(t, slotAgo(1), "scan");
    await t.run();
    expect(slots(t, "SELECT slot FROM run_steps ORDER BY slot")).toEqual([
      slotAgo(200),
      slotAgo(150),
      slotAgo(1),
    ]);
  });

  test("scans: a group keeps its first row, its latest recentScans and its current streak", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW, { recentScans: 1 });
    runRow(t, slotAgo(0));
    // "good": missed at 300, good since 200: keeps 100 days' worth from the miss on.
    scanRow(t, slotAgo(400), "good", true); // first row
    scanRow(t, slotAgo(350), "good", true); // removed
    scanRow(t, slotAgo(300), "good", false); // last miss: the streak starts here
    scanRow(t, slotAgo(200), "good", true);
    scanRow(t, slotAgo(100), "good", true);
    // "missing": good at 300, missing since: keeps from the last good on.
    scanRow(t, slotAgo(400), "missing", false); // first row
    scanRow(t, slotAgo(350), "missing", true); // removed
    scanRow(t, slotAgo(300), "missing", true); // last good
    scanRow(t, slotAgo(200), "missing", false);
    scanRow(t, slotAgo(100), "missing", false);
    // "steady": never missed: its first and latest rows.
    scanRow(t, slotAgo(400), "steady", true);
    scanRow(t, slotAgo(300), "steady", true); // removed
    scanRow(t, slotAgo(200), "steady", true);
    // "never": never good: every row stays.
    scanRow(t, slotAgo(400), "never", false);
    scanRow(t, slotAgo(300), "never", false);
    const out = await t.run();
    expect(out.runLogsRemoved.scanResults).toBe(3);
    const rows = t.sqlite
      .query("SELECT group_id AS g, slot FROM scan_results ORDER BY g, slot")
      .all() as { g: string; slot: string }[];
    const of = (g: string) => rows.filter((r) => r.g === g).map((r) => r.slot);
    expect(of("good")).toEqual([slotAgo(400), slotAgo(300), slotAgo(200), slotAgo(100)]);
    expect(of("missing")).toEqual([slotAgo(400), slotAgo(300), slotAgo(200), slotAgo(100)]);
    expect(of("steady")).toEqual([slotAgo(400), slotAgo(200)]);
    expect(of("never")).toEqual([slotAgo(400), slotAgo(300)]);
  });

  test("scans: a group's latest recentScans rows stay past the cutoff", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW, { recentScans: 3 });
    runRow(t, slotAgo(0));
    for (const days of [500, 400, 300, 200, 100]) scanRow(t, slotAgo(days), "g", true);
    await t.run();
    expect(slots(t, "SELECT slot FROM scan_results ORDER BY slot")).toEqual([
      slotAgo(500),
      slotAgo(300),
      slotAgo(200),
      slotAgo(100),
    ]);
  });

  test("scans: decided up to the board; scans after the latest finished run stay", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW, { recentScans: 1 });
    // The board is 300 days back; the 200-day run did not finish.
    runRow(t, slotAgo(300));
    runRow(t, slotAgo(200), "failed");
    // Missing since 400 up to the board; good in the unfinished run after it.
    scanRow(t, slotAgo(500), "g", true); // first row
    scanRow(t, slotAgo(450), "g", true); // last good up to the board
    scanRow(t, slotAgo(400), "g", false);
    scanRow(t, slotAgo(300), "g", false);
    scanRow(t, slotAgo(200), "g", true); // after the board
    await t.run();
    // Seen from the board the streak starts at 450, so nothing goes; deciding
    // over every row would have dropped the misses the page still counts.
    expect(slots(t, "SELECT slot FROM scan_results ORDER BY slot")).toEqual([
      slotAgo(500),
      slotAgo(450),
      slotAgo(400),
      slotAgo(300),
      slotAgo(200),
    ]);
  });

  test("scans: nothing is trimmed before any run finished", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW, { recentScans: 1 });
    for (const days of [500, 400, 300]) scanRow(t, slotAgo(days), "g", true);
    const out = await t.run();
    expect(out.runLogsRemoved.scanResults).toBe(0);
  });

  test("running again removes nothing more", async () => {
    const t = setup();
    for (const days of [100, 1]) runRow(t, slotAgo(days));
    await t.run();
    const out = await t.run();
    expect(out.runLogsRemoved).toEqual({ runs: 0, runSteps: 0, scanResults: 0, modelCalls: 0 });
  });
});

describe("D1 limits (lesson L40)", () => {
  test("compoundTerms counts the terms of each compound SELECT, level by level", () => {
    expect(compoundTerms("SELECT 1")).toBe(1);
    expect(compoundTerms("SELECT a FROM t UNION SELECT b FROM t UNION ALL SELECT c FROM t")).toBe(
      3,
    );
    expect(
      compoundTerms(
        "SELECT x WHERE y NOT IN (SELECT 1 UNION SELECT 2) AND z IN (SELECT 3 UNION SELECT 4)",
      ),
    ).toBe(2);
    expect(compoundTerms("SELECT 'a UNION b UNION c UNION d UNION e UNION f'")).toBe(1);
    const six = Array.from({ length: 6 }, (_, k) => `SELECT ${k}`).join(" UNION ");
    expect(compoundTerms(`SELECT x WHERE y IN (${six})`)).toBe(6);
  });
});
