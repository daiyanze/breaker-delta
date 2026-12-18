/** The attend step (#675) on an in-memory database, with a scripted scorer. */
import { describe, expect, test } from "bun:test";
import type { AttentionResult } from "@bd/contracts";
import { drizzleOver } from "@bd/db";
import { type AttendInput, fakeDriver, type ModelDriver } from "@bd/judge";
import { type AttendOutput, attendStep } from "../src/core/attend.ts";
import { computeStep } from "../src/core/compute.ts";
import type { StepContext } from "../src/core/runner.ts";
import { changeSettings } from "../src/core/settings.ts";
import { migratedDatabase, NOW, SLOT } from "./helpers.ts";

const LATER = "20261119T0600";

/**
 * Every axis `x`: the score is 10x under any weights (each row sums to 10).
 * `scores` are taken in order, one per call; a missing one fails the call.
 */
function scripted(scores: number[]) {
  const inputs: AttendInput[] = [];
  const fake = fakeDriver();
  const driver: ModelDriver = {
    ...fake,
    attend: async (input) => {
      inputs.push(input);
      const x = scores.shift();
      if (x === undefined) throw new Error("model down");
      const value: AttentionResult = {
        type: "model_release",
        axes: { significance: x, novelty: x, credibility: x, resonance: x, actionability: x },
      };
      const ok = await fake.attend?.(input);
      if (!ok) throw new Error("no fake");
      return { ...ok, value };
    },
  };
  return { driver, inputs };
}

function setup() {
  const { db, sqlite } = migratedDatabase({ waveAlgorithm: "v2" });
  const orm = drizzleOver(db);
  const ctx = (slot = SLOT): StepContext => ({
    slot,
    db: orm,
    now: () => NOW,
    outputs: new Map(),
  });
  const topic = (id: string, groups: string[], o: { formedAt?: number } = {}) => {
    sqlite.run(
      `INSERT INTO topics (id, slug, name, state, created_at, formed_at)
       VALUES (?1, ?1, ?1, ?2, 0, ?3)`,
      [id, o.formedAt ? "up" : "echo", o.formedAt ?? null],
    );
    groups.forEach((group, i) => {
      sqlite.run(
        `INSERT INTO echoes (id, url, group_id, title, excerpt, first_seen_at, first_slot, topic_id)
         VALUES (?1, ?2, ?3, 'Title', ?4, ?5, ?6, ?7)`,
        [
          `${id}-${i}`,
          `https://x${i}.test/${id}`,
          group,
          i === 0 ? "An excerpt" : null,
          NOW - 60_000 + i,
          SLOT,
          id,
        ],
      );
    });
  };
  const rows = () =>
    sqlite
      .query(
        "SELECT topic_id, slot, vote, participants, content_type, score FROM topic_attention ORDER BY id",
      )
      .all() as {
      topic_id: string;
      slot: string;
      vote: number;
      participants: number;
      content_type: string;
      score: number;
    }[];
  const run = async (driver: ModelDriver | null, slot = SLOT) =>
    (await attendStep({ driver }).run(ctx(slot))) as AttendOutput;
  return { sqlite, orm, ctx, topic, rows, run };
}

const THREE = ["hn", "lobsters", "github"];

describe("early signals (issue 677)", () => {
  test("a topic below the threshold with an official echo is scored, within earlyScoresPerRun", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW - 1, { earlyScoresPerRun: 1 });
    t.topic("blog", ["official_blogs"]);
    t.topic("blog2", ["official_blogs", "hn"]);
    t.topic("plain", ["devto"]);
    const m = scripted([8, 8, 8]);
    expect(await t.run(m.driver)).toMatchObject({
      candidates: 2,
      early: 2,
      votes: 1,
      deferred: 1,
    });
    // Most participants first.
    expect(t.rows().map((r) => [r.topic_id, r.participants])).toEqual([["blog2", 2]]);
  });

  test("the wave gate's budget and the early budget are separate; waves go first", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW - 1, { attentionPerRun: 1, earlyScoresPerRun: 1 });
    t.topic("wave", THREE);
    t.topic("blog", ["official_blogs"]);
    expect(await t.run(scripted([8, 8]).driver)).toMatchObject({ votes: 2, early: 1 });
    expect(t.rows().map((r) => r.topic_id)).toEqual(["wave", "blog"]);
  });

  test("an early score near earlyThreshold gets a second vote", async () => {
    const t = setup();
    t.topic("blog", ["official_blogs"]);
    // 60 is within 12 of 70.
    expect(await t.run(scripted([6, 8]).driver)).toMatchObject({ votes: 2, secondVotes: 1 });
  });

  test("earlyThreshold 0: no early calls; with the gate off too, the step is off", async () => {
    const t = setup();
    t.topic("blog", ["official_blogs"]);
    await changeSettings(t.orm, NOW - 1, { earlyThreshold: 0 });
    expect(await t.run(scripted([8]).driver)).toMatchObject({ candidates: 0, votes: 0 });
    await changeSettings(t.orm, NOW - 1, { earlyThreshold: 0, attentionThreshold: 0 });
    expect((await t.run(scripted([8]).driver)).skipped).toBe("off");
    // The gate off, early on: early candidates are still scored.
    await changeSettings(t.orm, NOW - 1, { earlyThreshold: 70, attentionThreshold: 0 });
    t.topic("wave", THREE);
    expect(await t.run(scripted([8]).driver)).toMatchObject({ candidates: 1, early: 1 });
  });
});

describe("attend step", () => {
  test("scores only topics at the threshold that never formed; code computes the score", async () => {
    const t = setup();
    t.topic("ready", THREE);
    t.topic("small", ["hn", "lobsters"]);
    t.topic("wave", THREE, { formedAt: NOW - 3_600_000 });
    const m = scripted([8]);
    expect(await t.run(m.driver)).toEqual({
      candidates: 1,
      votes: 1,
      secondVotes: 0,
      failed: 0,
      deferred: 0,
      early: 0,
    });
    expect(t.rows()).toEqual([
      {
        topic_id: "ready",
        slot: SLOT,
        vote: 1,
        participants: 3,
        content_type: "model_release",
        score: 80,
      },
    ]);
    // The scorer sees ids, titles and excerpts only: no group, URL or count.
    expect(m.inputs[0]).toEqual({
      echoes: [
        { id: "ready-0", title: "Title", summary: "An excerpt" },
        { id: "ready-1", title: "Title" },
        { id: "ready-2", title: "Title" },
      ],
    });
  });

  test("a first score within the band gets a second vote; compute reads the floor of the mean", async () => {
    const t = setup();
    t.topic("t1", THREE);
    // 50 is within 12 of 55: a second vote, 70. Mean 60: it forms.
    expect(await t.run(scripted([5, 7]).driver)).toMatchObject({ votes: 2, secondVotes: 1 });
    expect(t.rows().map((r) => [r.vote, r.score])).toEqual([
      [1, 50],
      [2, 70],
    ]);
    const out = (await computeStep().run(t.ctx())) as { formed: string[] };
    expect(out.formed).toEqual(["t1"]);
  });

  test("a low round holds the topic back until its participants double", async () => {
    const t = setup();
    t.topic("t1", THREE);
    expect(await t.run(scripted([2]).driver)).toMatchObject({ votes: 1, secondVotes: 0 });
    expect(((await computeStep().run(t.ctx())) as { formed: string[] }).formed).toEqual([]);
    // Next run, same participants: no new round.
    expect(await t.run(scripted([9]).driver, LATER)).toMatchObject({ candidates: 0, votes: 0 });
    // Six participants: scored again.
    for (const [i, group] of ["reddit", "bluesky", "devto"].entries()) {
      t.sqlite.run(
        `INSERT INTO echoes (id, url, group_id, title, first_seen_at, first_slot, topic_id)
         VALUES (?1, ?2, ?3, 'Title', ?4, ?5, 't1')`,
        [`more-${i}`, `https://more${i}.test/t1`, group, NOW, SLOT],
      );
    }
    expect(await t.run(scripted([9]).driver, LATER)).toMatchObject({ candidates: 1, votes: 1 });
  });

  test("attentionPerRun caps the calls; the rest wait, most participants first", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW - 1, { attentionPerRun: 1 });
    t.topic("a", THREE);
    t.topic("b", [...THREE, "reddit"]);
    expect(await t.run(scripted([8, 8]).driver)).toMatchObject({
      candidates: 2,
      votes: 1,
      deferred: 1,
    });
    expect(t.rows().map((r) => r.topic_id)).toEqual(["b"]);
  });

  test("a failed call stores nothing and the topic is tried again", async () => {
    const t = setup();
    t.topic("t1", THREE);
    expect(await t.run(scripted([]).driver)).toMatchObject({ votes: 0, failed: 1 });
    expect(t.rows()).toEqual([]);
    expect(await t.run(scripted([8]).driver, LATER)).toMatchObject({ votes: 1 });
  });

  test("a resumed attempt asks only the missing second vote", async () => {
    const t = setup();
    t.topic("t1", THREE);
    // The first attempt stored vote 1 (50) and failed before vote 2.
    expect(await t.run(scripted([5]).driver)).toMatchObject({ votes: 1, failed: 1 });
    expect(await t.run(scripted([7]).driver)).toMatchObject({ votes: 1, secondVotes: 1 });
    expect(t.rows().map((r) => r.vote)).toEqual([1, 2]);
  });

  test("off at threshold 0, skipped with no attend model", async () => {
    const t = setup();
    t.topic("t1", THREE);
    expect((await t.run(null)).skipped).toBe("no-model");
    const { attend: _, ...noAttend } = fakeDriver();
    expect((await t.run(noAttend)).skipped).toBe("no-model");
    await changeSettings(t.orm, NOW - 1, { attentionThreshold: 0, earlyThreshold: 0 });
    expect((await t.run(scripted([8]).driver)).skipped).toBe("off");
    expect(t.rows()).toEqual([]);
  });
});

describe("radar's candidates (ADR 0038, section 4)", () => {
  test("scores what radar would move out of echo with the gate open, and nothing else", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW - 1, { waveAlgorithm: "radar", attentionThreshold: 60 });
    t.topic("would", ["official_blogs", "hackernews", "tech_media"]);
    t.topic("alone", ["official_blogs"]);
    const { driver } = scripted([9]);
    const out = await t.run(driver);
    expect(out).toMatchObject({ candidates: 1, votes: 1, early: 0 });
    expect(t.rows()).toMatchObject([{ topic_id: "would", vote: 1, participants: 3, score: 90 }]);
    // Scored once: the next run asks again only when its participants double.
    expect(await t.run(scripted([]).driver, LATER)).toMatchObject({ candidates: 0, votes: 0 });
  });
});
