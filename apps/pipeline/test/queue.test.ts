/**
 * The summarize job queue (ADR 0025, #457): the summarize step hands a wave
 * to the owner's machine as a job, uses a checked answer, and goes down the
 * chain when the job is too old, failed, invalid or the runner is away.
 * Assertions compare ids, statuses and counts; the echoes are made-up
 * headlines, never fetched text (invariant 6).
 */
import { describe, expect, test } from "bun:test";
import {
  QUEUE_URL,
  SettingsSchema,
  type SettingsSchema as SettingsSchemaType,
  type SummarizeResult,
} from "@bd/contracts";
import { slotStart } from "@bd/core";
import { drizzleOver } from "@bd/db";
import {
  driverPrompts,
  fakeDriver,
  fakeSummarize,
  type ModelDriver,
  PROMPTS as SHIPPED,
} from "@bd/judge";
import { commitStep } from "../src/core/commit.ts";
import { runModel, type SummarizeQueue } from "../src/core/model.ts";
import {
  checkAnswer,
  type JobRequest,
  jobAnswerKey,
  jobRequestKey,
  LAST_POLL_KEY,
  reportedModel,
} from "../src/core/queue.ts";
import { runSlot, type Step } from "../src/core/runner.ts";
import { selectStep } from "../src/core/select.ts";
import { changeSettings } from "../src/core/settings.ts";
import {
  type Draft,
  draftKey,
  type SummarizeOutput,
  summarizeStep,
} from "../src/core/summarize.ts";
import { validateStep } from "../src/core/validate.ts";
import { memoryBlobs, migratedDatabase, NOW, SLOT } from "./helpers.ts";

const NEXT = "20261119T0600";
const NEXT_NOW = NOW + 3_600_000;
const MINUTE = 60_000;
const PROMPTS = driverPrompts(SHIPPED);
const QUEUE: SummarizeQueue = { name: "local-agent", promptVersion: "summarize-v2" };

type Row = Record<string, unknown>;

function setup({ chain = fakeDriver() as ModelDriver | null, queue = QUEUE } = {}) {
  const { db, sqlite } = migratedDatabase();
  const orm = drizzleOver(db);
  const { blobs, store } = memoryBlobs();
  let n = 0;
  const wave = (id: string, count = 3, slot = SLOT) => {
    sqlite.run(
      `INSERT OR IGNORE INTO topics (id, slug, name, state, created_at, formed_at)
       VALUES (?1, ?1, ?2, 'up', 0, ?3)`,
      [id, `Topic ${id} launch`, slotStart(slot)],
    );
    sqlite.run(
      `INSERT INTO wave_points (slot, topic_id, state, height, rank, source_count, echo_count)
       VALUES (?1, ?2, 'up', 10, 1, 3, ?3)`,
      [slot, id, count],
    );
    for (let i = 0; i < count; i++) {
      n++;
      sqlite.run(
        `INSERT INTO echoes (id, url, group_id, title, first_seen_at, first_slot, topic_id)
         VALUES (?1, ?2, ?3, 'A headline', ?4, ?5, ?6)`,
        [`e${n}`, `https://x.test/${n}`, `g${i}`, slotStart(slot) + n, slot, id],
      );
    }
  };
  const step = () => summarizeStep({ driver: chain, blobs, queue });
  const steps = (): Step[] => [
    selectStep(),
    step(),
    validateStep({ blobs }),
    commitStep({ blobs, groups: [] }),
  ];
  const run = async (slot = SLOT, now = NOW) => {
    const outcome = await runSlot(orm, () => now, slot, steps(), {
      maxAttempts: 1,
      leaseMs: 60_000,
    });
    const row = sqlite
      .query("SELECT output FROM run_steps WHERE slot = ?1 AND step = 'summarize'")
      .get(slot) as { output: string } | null;
    return { outcome, summarize: JSON.parse(row?.output ?? "null") as SummarizeOutput };
  };
  /** The runner polled at `at`, with `promptVersion`. */
  const poll = (at: number, promptVersion: string | null = QUEUE.promptVersion) =>
    blobs.put(LAST_POLL_KEY, JSON.stringify({ at, promptVersion }));
  const all = (q: string, ...p: unknown[]) =>
    sqlite.query(q).all(...(p as (string | number | null)[])) as Row[];
  const jobs = () => all("SELECT * FROM model_jobs ORDER BY created_at");
  /** The runner's answer, as the jobs API will store it (#457, a later PR). */
  const answer = async (
    id: string,
    edit: (r: SummarizeResult) => unknown = (r) => r,
    model = "claude-opus-5-5",
  ) => {
    const [job] = all("SELECT created_slot FROM model_jobs WHERE id = ?1", id);
    const slot = String(job?.created_slot);
    const request = JSON.parse(store.get(jobRequestKey(slot, id)) ?? "") as JobRequest;
    const answerId = `a${id}`;
    await blobs.put(
      jobAnswerKey(slot, id, answerId),
      JSON.stringify({ answer: edit(fakeSummarize(request)), model }),
    );
    sqlite.run(
      `UPDATE model_jobs SET status = 'answered', model = ?2, answered_at = ?3, answer_id = ?4
       WHERE id = ?1`,
      [id, reportedModel(model), NOW + MINUTE, answerId],
    );
  };
  return { sqlite, orm, blobs, store, wave, run, poll, all, jobs, answer, step };
}

describe("summarize with the job queue (ADR 0025)", () => {
  test("with no runner poll the queue is off: no job, the chain writes the draft", async () => {
    const t = setup();
    t.wave("t1");
    const { summarize } = await t.run();
    expect(summarize).toEqual({ drafted: [{ topicId: "t1", reason: "formed" }], failed: [] });
    expect(t.jobs()).toEqual([]);
  });

  test("a poll with another prompt version, or too old, does not turn it on", async () => {
    const t = setup();
    await t.poll(NOW, "summarize-v1");
    t.wave("t1");
    expect((await t.run()).summarize.drafted).toHaveLength(1);
    const u = setup();
    await u.poll(NOW - 31 * MINUTE);
    u.wave("t1");
    expect((await u.run()).summarize.drafted).toHaveLength(1);
    expect(u.jobs()).toEqual([]);
  });

  test("with the queue on, a wave becomes a job and stays due; the row holds no text", async () => {
    const t = setup();
    await t.poll(NOW);
    t.wave("t1");
    const { summarize } = await t.run();
    expect(summarize).toEqual({ drafted: [], failed: [], queued: ["t1"] });
    const [job] = t.jobs();
    expect(job).toMatchObject({
      task: "summarize",
      topic_id: "t1",
      reason: "formed",
      created_slot: SLOT,
      prompt_version: "summarize-v2",
      status: "pending",
      model: null,
    });
    expect(JSON.stringify(job)).not.toContain("headline");
    const request = JSON.parse(t.store.get(jobRequestKey(SLOT, String(job?.id))) ?? "");
    expect(request.echoes.map((e: { id: string }) => e.id)).toEqual(["e1", "e2", "e3"]);
    expect(jobRequestKey(SLOT, "x")).toStartWith(`raw/${SLOT}/`); // removed by retention
    expect(t.all("SELECT * FROM summaries")).toEqual([]);
  });

  test("an answered job is the draft at the next run, written by the queue entry's name", async () => {
    const t = setup();
    await t.poll(NOW);
    t.wave("t1");
    await t.run();
    const id = String(t.jobs()[0]?.id);
    await t.answer(id);
    await t.poll(NEXT_NOW - MINUTE);
    t.wave("t1", 1, NEXT);
    const { summarize } = await t.run(NEXT, NEXT_NOW);
    expect(summarize.drafted).toEqual([{ topicId: "t1", reason: "formed" }]);
    const draft = JSON.parse(t.store.get(draftKey(NEXT, "t1")) ?? "") as Draft;
    expect(draft).toMatchObject({
      provider: "local-agent",
      model: "claude-opus-5-5",
      promptVersion: "summarize-v2",
      offered: ["e1", "e2", "e3"],
      first: true,
    });
    expect(t.all("SELECT status, used_slot FROM model_jobs")).toEqual([
      { status: "used", used_slot: NEXT },
    ]);
    expect(t.all("SELECT writer, model FROM summaries")).toEqual([
      { writer: "local-agent", model: "claude-opus-5-5" },
    ]);
    expect(t.all("SELECT provider, model, prompt_version, outcome FROM model_calls")).toEqual([
      {
        provider: "local-agent",
        model: "claude-opus-5-5",
        prompt_version: "summarize-v2",
        outcome: "ok",
      },
    ]);
  });

  test("the reported model is kept only when it looks like a model name", async () => {
    expect(reportedModel("gpt-5.1/codex:latest")).toBe("gpt-5.1/codex:latest");
    expect(reportedModel("<b>me</b>")).toBe("unknown");
    expect(reportedModel("x".repeat(65))).toBe("unknown");
    expect(reportedModel(42)).toBe("unknown");
  });

  test("an answer is used even with the runner away; a pending job is then expired", async () => {
    const t = setup();
    await t.poll(NOW);
    t.wave("t1");
    t.wave("t2");
    await t.run();
    const [a] = t.jobs();
    await t.answer(String(a?.id));
    // No poll since: the queue is off for the next run.
    t.wave("t1", 1, NEXT);
    t.wave("t2", 1, NEXT);
    const { summarize } = await t.run(NEXT, NEXT_NOW);
    expect(summarize.drafted.map((d) => d.topicId).sort()).toEqual(["t1", "t2"]);
    expect(t.all("SELECT topic_id, status FROM model_jobs ORDER BY topic_id")).toEqual([
      { topic_id: "t1", status: "used" },
      { topic_id: "t2", status: "expired" },
    ]);
    expect(t.all("SELECT writer FROM summaries ORDER BY topic_id")).toEqual([
      { writer: "local-agent" },
      { writer: "fake" },
    ]);
  });

  test("a pending job older than queueFallbackMinutes is expired and the chain answers", async () => {
    const t = setup();
    await t.poll(NOW);
    t.wave("t1");
    await t.run();
    await t.poll(NEXT_NOW - MINUTE); // the runner is there, but did not answer
    t.wave("t1", 1, NEXT);
    const { summarize } = await t.run(NEXT, NEXT_NOW);
    expect(summarize.drafted).toEqual([{ topicId: "t1", reason: "formed" }]);
    expect(t.all("SELECT status FROM model_jobs")).toEqual([{ status: "expired" }]);
    expect(t.all("SELECT provider, outcome FROM model_calls ORDER BY id")).toEqual([
      { provider: "local-agent", outcome: "error" },
      { provider: "fake", outcome: "ok" },
    ]);
    expect(t.all("SELECT writer FROM summaries")).toEqual([{ writer: "fake" }]);
  });

  test("a younger pending job leaves the wave due without calling the chain", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW, { queueFallbackMinutes: 120 });
    await t.poll(NOW);
    t.wave("t1");
    await t.run();
    await t.poll(NEXT_NOW - MINUTE);
    t.wave("t1", 1, NEXT);
    const { summarize } = await t.run(NEXT, NEXT_NOW);
    expect(summarize).toEqual({ drafted: [], failed: [], queued: ["t1"] });
    expect(t.all("SELECT status FROM model_jobs")).toEqual([{ status: "pending" }]);
  });

  test("a failed job is expired and the chain answers in the same run", async () => {
    const t = setup();
    await t.poll(NOW);
    t.wave("t1");
    await t.run();
    t.sqlite.run("UPDATE model_jobs SET status = 'failed'");
    await t.poll(NOW + 10 * MINUTE);
    t.wave("t1", 1, NEXT);
    const { summarize } = await t.run(NEXT, NOW + 11 * MINUTE);
    expect(summarize.drafted).toHaveLength(1);
    expect(t.all("SELECT status FROM model_jobs")).toEqual([{ status: "expired" }]);
  });

  test("an answer citing an echo it was not offered is rejected and the chain answers", async () => {
    const t = setup();
    await t.poll(NOW);
    t.wave("t1");
    await t.run();
    await t.answer(String(t.jobs()[0]?.id), (r) => ({ ...r, evidenceEchoIds: ["e999"] }));
    t.wave("t1", 1, NEXT);
    const { summarize } = await t.run(NEXT, NEXT_NOW);
    expect(summarize.drafted).toHaveLength(1);
    expect(t.all("SELECT status FROM model_jobs")).toEqual([{ status: "rejected" }]);
    expect(t.all("SELECT provider, outcome FROM model_calls ORDER BY id")).toEqual([
      { provider: "local-agent", outcome: "invalid" },
      { provider: "fake", outcome: "ok" },
    ]);
    expect(t.all("SELECT writer FROM summaries")).toEqual([{ writer: "fake" }]);
  });

  test("an answer outside the strict contract fails the check", () => {
    const answer = fakeSummarize({
      name: "n",
      echoes: [{ id: "e1", title: "t" }],
      languages: ["en"],
      first: false,
    });
    expect(checkAnswer(answer, ["e1"]).ok).toBe(true);
    expect(checkAnswer({ ...answer, url: "https://x.test" }, ["e1"]).ok).toBe(false);
    expect(checkAnswer({ ...answer, height: 9 }, ["e1"]).ok).toBe(false);
    expect(checkAnswer(answer, ["e2"]).ok).toBe(false);
  });

  test("an answered job whose blobs retention removed counts as expired", async () => {
    const t = setup();
    await t.poll(NOW);
    t.wave("t1");
    await t.run();
    await t.answer(String(t.jobs()[0]?.id));
    for (const key of [...t.store.keys()]) if (key.includes("/jobs/")) t.store.delete(key);
    t.wave("t1", 1, NEXT);
    const { summarize } = await t.run(NEXT, NEXT_NOW);
    expect(summarize.drafted).toHaveLength(1);
    expect(t.all("SELECT status FROM model_jobs")).toEqual([{ status: "expired" }]);
  });

  test("a job made for another reason is expired, not used", async () => {
    const t = setup();
    await t.poll(NOW);
    t.wave("t1");
    await t.run();
    const id = String(t.jobs()[0]?.id);
    await t.answer(id);
    t.sqlite.run("UPDATE model_jobs SET reason = 'rising' WHERE id = ?1", [id]);
    await t.poll(NEXT_NOW - MINUTE);
    t.wave("t1", 1, NEXT);
    const { summarize } = await t.run(NEXT, NEXT_NOW);
    expect(summarize).toEqual({ drafted: [], failed: [], queued: ["t1"] });
    expect(t.all("SELECT reason, status FROM model_jobs ORDER BY created_at")).toEqual([
      { reason: "rising", status: "expired" },
      { reason: "formed", status: "pending" },
    ]);
    expect(t.all("SELECT provider, outcome FROM model_calls")).toEqual([
      { provider: "local-agent", outcome: "error" },
    ]);
  });

  test("with only the queue and the queue off, the step is skipped, as with no model", async () => {
    const t = setup({ chain: null });
    t.wave("t1");
    const { summarize } = await t.run();
    expect(summarize).toEqual({ drafted: [], failed: [], skipped: true });
  });

  test("with only the queue and it off, an answered job is still used", async () => {
    const t = setup({ chain: null });
    await t.poll(NOW);
    t.wave("t1");
    t.wave("t2");
    await t.run();
    await t.answer(String(t.all("SELECT id FROM model_jobs WHERE topic_id = 't1'")[0]?.id));
    t.wave("t1", 1, NEXT);
    t.wave("t2", 1, NEXT);
    const { summarize } = await t.run(NEXT, NEXT_NOW);
    expect(summarize).toEqual({
      drafted: [{ topicId: "t1", reason: "formed" }],
      failed: [],
      noChain: ["t2"],
    });
  });

  test("a pending job of another prompt version is expired at once, with its usage row", async () => {
    const t = setup();
    await t.poll(NOW);
    t.wave("t1");
    await t.run();
    t.sqlite.run("UPDATE model_jobs SET prompt_version = 'summarize-v1'");
    await t.poll(NOW + 2 * MINUTE);
    t.wave("t1", 1, NEXT);
    const { summarize } = await t.run(NEXT, NOW + 3 * MINUTE);
    expect(summarize).toEqual({ drafted: [], failed: [], queued: ["t1"] });
    expect(t.all("SELECT prompt_version, status FROM model_jobs ORDER BY created_at")).toEqual([
      { prompt_version: "summarize-v1", status: "expired" },
      { prompt_version: "summarize-v2", status: "pending" },
    ]);
    expect(t.all("SELECT outcome FROM model_calls")).toEqual([{ outcome: "error" }]);
  });

  test("an answer citing an echo that has left the wave is rejected", async () => {
    const t = setup();
    await t.poll(NOW);
    t.wave("t1");
    await t.run();
    await t.answer(String(t.jobs()[0]?.id));
    t.sqlite.run("UPDATE echoes SET topic_id = 'other' WHERE id = 'e1'");
    t.wave("t1", 1, NEXT);
    await t.run(NEXT, NEXT_NOW);
    expect(t.all("SELECT status FROM model_jobs")).toEqual([{ status: "rejected" }]);
  });

  test("a losing post's blob does not replace the accepted answer", async () => {
    const t = setup();
    await t.poll(NOW);
    t.wave("t1");
    await t.run();
    const id = String(t.jobs()[0]?.id);
    await t.answer(id);
    // A second post writes its own key; the row still names the first.
    await t.blobs.put(
      jobAnswerKey(SLOT, id, "late"),
      JSON.stringify({ answer: { texts: [] }, model: "x" }),
    );
    t.wave("t1", 1, NEXT);
    const { summarize } = await t.run(NEXT, NEXT_NOW);
    expect(summarize.drafted).toHaveLength(1);
    expect(t.all("SELECT status FROM model_jobs")).toEqual([{ status: "used" }]);
  });

  test("when another writer moved the job first, the step does not use or end it", async () => {
    const t = setup();
    await t.poll(NOW);
    t.wave("t1");
    await t.run();
    await t.answer(String(t.jobs()[0]?.id));
    // Between the step's read and its update, the job is used elsewhere.
    t.sqlite.run(`CREATE TRIGGER steal BEFORE UPDATE ON model_jobs
      WHEN NEW.status = 'used' AND OLD.status = 'answered'
      BEGIN SELECT RAISE(IGNORE); END`);
    t.wave("t1", 1, NEXT);
    const { summarize } = await t.run(NEXT, NEXT_NOW);
    expect(t.all("SELECT status FROM model_jobs")).toEqual([{ status: "answered" }]);
    expect(t.all("SELECT provider FROM model_calls")).toEqual([{ provider: "fake" }]);
    expect(summarize.drafted).toHaveLength(1);
  });

  test("with no chain and no queue the step is skipped, as before", async () => {
    const { blobs } = memoryBlobs();
    const out = await summarizeStep({ driver: null, blobs, queue: null }).run({
      slot: SLOT,
      db: drizzleOver(migratedDatabase().db),
      now: () => NOW,
      outputs: new Map(),
    });
    expect(out).toEqual({ drafted: [], failed: [], skipped: true });
  });

  test("a retried step of the slot that used an answer reads it again", async () => {
    const t = setup();
    await t.poll(NOW);
    t.wave("t1");
    await t.run();
    await t.answer(String(t.jobs()[0]?.id));
    t.wave("t1", 1, NEXT);
    await t.run(NEXT, NEXT_NOW);
    t.store.delete(draftKey(NEXT, "t1"));
    const select = t.sqlite
      .query("SELECT output FROM run_steps WHERE slot = ?1 AND step = 'select'")
      .get(NEXT) as { output: string };
    const again = (await t.step().run({
      slot: NEXT,
      db: t.orm,
      now: () => NEXT_NOW + MINUTE,
      outputs: new Map([["select", JSON.parse(select.output)]]),
    })) as SummarizeOutput;
    expect(again.drafted).toEqual([{ topicId: "t1", reason: "formed" }]);
    expect(JSON.parse(t.store.get(draftKey(NEXT, "t1")) ?? "").provider).toBe("local-agent");
    expect(t.all("SELECT outcome FROM model_calls")).toEqual([{ outcome: "ok" }]);
  });

  test("one open job per wave: a second insert is refused by the index", async () => {
    const t = setup();
    await t.poll(NOW);
    t.wave("t1");
    await t.run();
    expect(() =>
      t.sqlite.run(
        `INSERT INTO model_jobs (id, task, topic_id, reason, created_slot, status, created_at)
         VALUES ('j2', 'summarize', 't1', 'formed', ?1, 'pending', 0)`,
        [SLOT],
      ),
    ).toThrow();
  });
});

describe("model_jobs indexes", () => {
  const plan = (q: string) => {
    const { sqlite } = migratedDatabase();
    return JSON.stringify(sqlite.query(`EXPLAIN QUERY PLAN ${q}`).all());
  };

  test("the step's lookups and the poll use an index, not a scan", () => {
    expect(
      plan(`SELECT * FROM model_jobs WHERE topic_id = 't' AND task = 'summarize'
            AND status IN ('pending', 'answered', 'failed') ORDER BY created_at DESC`),
    ).toContain("model_jobs_topic");
    expect(
      plan(`SELECT * FROM model_jobs WHERE topic_id = 't' AND task = 'summarize'
            AND status = 'used' AND used_slot = 's'`),
    ).toContain("model_jobs_topic");
    expect(
      plan("SELECT id FROM model_jobs WHERE status = 'pending' ORDER BY created_at"),
    ).toContain("model_jobs_pending");
  });
});

describe("settings for the queue", () => {
  const queue = { name: "local-agent", baseUrl: QUEUE_URL, model: "local" };
  const hosted = { name: "groq", baseUrl: "https://api.groq.com/openai/v1", model: "m" };
  const parse = (s: Record<string, unknown>) => SettingsSchema.safeParse(s).success;

  test("the queue is accepted first in summarizeProviders, once", () => {
    expect(parse({ summarizeProviders: [queue, hosted] })).toBe(true);
    expect(parse({ summarizeProviders: [queue] })).toBe(true);
    expect(parse({ summarizeProviders: [hosted, queue] })).toBe(false);
    expect(parse({ summarizeProviders: [queue, queue] })).toBe(false);
  });

  test("the queue takes no key and only its reserved URL", () => {
    expect(parse({ summarizeProviders: [{ ...queue, apiKeyRef: "GROQ_API_KEY" }] })).toBe(false);
    expect(parse({ summarizeProviders: [{ ...queue, baseUrl: "queue://other" }] })).toBe(false);
  });

  test("the queue is accepted first in assignProviders (ADR 0030), refused in reviewProviders", () => {
    expect(parse({ assignProviders: [queue] })).toBe(true);
    expect(parse({ assignProviders: [queue, hosted] })).toBe(true);
    expect(parse({ assignProviders: [hosted, queue] })).toBe(false);
    expect(parse({ assignProviders: [{ ...queue, apiKeyRef: "GROQ_API_KEY" }] })).toBe(false);
    expect(parse({ reviewProviders: [queue] })).toBe(false);
  });

  test("queueFallbackMinutes defaults to 30, between 10 and 720", () => {
    expect(SettingsSchema.parse({}).queueFallbackMinutes).toBe(30);
    expect(parse({ queueFallbackMinutes: 9 })).toBe(false);
    expect(parse({ queueFallbackMinutes: 721 })).toBe(false);
  });
});

describe("runModel with the queue", () => {
  const none = () => undefined;
  const queue = { name: "local-agent", baseUrl: QUEUE_URL, model: "local" };
  const local = { name: "bridge", baseUrl: "http://127.0.0.1:8789/v1", model: "m" };

  test("the queue entry gives summarizeQueue, and the chain is the rest", () => {
    const m = runModel(
      null,
      { assignProviders: [], summarizeProviders: [queue, local] },
      none,
      fetch,
      PROMPTS,
    );
    expect(m.summarizeQueue).toEqual({
      name: "local-agent",
      promptVersion: PROMPTS.versions?.summarize ?? null,
    });
    expect(m.summarize).not.toBeNull();
  });

  test("with the queue alone there is no chain, and without prompts no queue", () => {
    const only = { assignProviders: [], summarizeProviders: [queue] };
    const m = runModel(null, only, none, fetch, PROMPTS);
    expect(m.summarize).toBeNull();
    expect(m.summarizeQueue).not.toBeNull();
    expect(runModel(null, only, none, fetch).summarizeQueue).toBeNull();
    expect(runModel("fake", only, none, fetch, PROMPTS).summarizeQueue).toBeNull();
  });
});
