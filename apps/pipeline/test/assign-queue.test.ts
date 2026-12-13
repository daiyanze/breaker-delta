/**
 * The assign job queue (ADR 0030, #603): with `queue://local` first in
 * `assignProviders`, the assign step hands batches to the owner's machine,
 * places echoes from a checked answer on a later run, and goes down the
 * chain when a job is too old, failed or the runner is away. The jobs API
 * hands out assign jobs only to a runner that asks for them. Echo titles are
 * made-up headlines, never fetched text (invariant 6); the token is fake.
 */
import { describe, expect, test } from "bun:test";
import { type AssignResult, QUEUE_URL } from "@bd/contracts";
import { drizzleOver } from "@bd/db";
import { type AssignInput, driverPrompts, type ModelDriver, PROMPTS as SHIPPED } from "@bd/judge";
import { alerts } from "../src/core/alerts.ts";
import { createPipeline, pipelineConfig } from "../src/core/app.ts";
import { type AssignOutput, assignStep } from "../src/core/assign.ts";
import { type AssignJobRequest, createAssignJob } from "../src/core/assign-queue.ts";
import { type AssignQueue, runModel } from "../src/core/model.ts";
import { jobAnswerKey, jobRequestKey, LAST_POLL_KEY } from "../src/core/queue.ts";
import type { StepContext } from "../src/core/runner.ts";
import { changeSettings } from "../src/core/settings.ts";
import { memoryBlobs, migratedDatabase, NOW, SLOT } from "./helpers.ts";

const MINUTE = 60_000;
const PROMPTS = driverPrompts(SHIPPED);
const VERSION = PROMPTS.versions?.assign ?? null;
const QUEUE: AssignQueue = { name: "local-agent", promptVersion: VERSION };
const TOKEN = "fake-jobs-token-for-tests";

type Row = Record<string, unknown>;

/** A chain that records its inputs and puts every echo in a new topic. */
function chain() {
  const inputs: AssignInput[] = [];
  const driver: ModelDriver = {
    async assign(input) {
      inputs.push(structuredClone(input));
      return {
        value: {
          assignments: input.echoes.map((e) => ({
            echoId: e.id,
            newTopic: { name: `Chain ${e.id}` },
          })),
        },
        provider: "test",
        model: "test",
        promptVersion: null,
        repaired: false,
        calls: [],
      };
    },
    summarize: () => Promise.reject(new Error("not used")),
  };
  return { driver, inputs };
}

function setup({ withChain = true } = {}) {
  const { db, sqlite } = migratedDatabase();
  const orm = drizzleOver(db);
  const { blobs, store } = memoryBlobs();
  const c = chain();
  const echo = (id: string, title = `Rust ${id} release`) =>
    sqlite
      .query(
        "INSERT INTO echoes (id, url, group_id, title, first_seen_at, first_slot) VALUES (?, ?, 'g', ?, ?, ?)",
      )
      .run(id, `https://x.test/${id}`, title, NOW, SLOT);
  const topic = (id: string, name: string, merged: string | null = null) =>
    sqlite
      .query(
        "INSERT INTO topics (id, slug, name, state, created_at, merged_into) VALUES (?, ?, ?, 'echo', ?, ?)",
      )
      .run(id, id, name, NOW, merged);
  const ctx = (now: number, slot = SLOT): StepContext => ({
    slot,
    db: orm,
    now: () => now,
    outputs: new Map(),
  });
  const run = (now = NOW, slot = SLOT) =>
    assignStep({ driver: withChain ? c.driver : null, queue: QUEUE, blobs }).run(
      ctx(now, slot),
    ) as Promise<AssignOutput>;
  /** The runner polled at `at`; `asksAssign` false: a runner that answers summarize only. */
  const poll = (at: number, asksAssign = true, assignPromptVersion: string | null = VERSION) =>
    blobs.put(
      LAST_POLL_KEY,
      JSON.stringify({
        at,
        promptVersion: "summarize-v2",
        ...(asksAssign ? { assignPromptVersion } : {}),
      }),
    );
  const all = (q: string) => sqlite.query(q).all() as Row[];
  const jobs = () => all("SELECT * FROM assign_jobs ORDER BY created_at, id");
  const request = (id: string, slot = SLOT) =>
    JSON.parse(store.get(jobRequestKey(slot, id)) ?? "null") as AssignJobRequest;
  /** The runner's answer, as the jobs API stores it. */
  const answer = async (id: string, value: AssignResult, model = "claude-code") => {
    const answerId = `x${id}`;
    await blobs.put(jobAnswerKey(SLOT, id, answerId), JSON.stringify({ answer: value, model }));
    sqlite.run(
      "UPDATE assign_jobs SET status = 'answered', model = ?2, answer_id = ?3, answered_at = ?4 WHERE id = ?1",
      [id, model, answerId, NOW + MINUTE],
    );
  };
  const placed = () =>
    Object.fromEntries(
      (
        all("SELECT id, topic_id FROM echoes ORDER BY id") as {
          id: string;
          topic_id: string | null;
        }[]
      ).map((r) => [r.id, r.topic_id]),
    );
  const calls = () => all("SELECT provider, outcome FROM model_calls ORDER BY rowid");
  return {
    orm,
    sqlite,
    blobs,
    store,
    chain: c,
    echo,
    topic,
    run,
    poll,
    jobs,
    request,
    answer,
    placed,
    calls,
  };
}

describe("the assign step with the queue (ADR 0030)", () => {
  test("with a fresh poll it makes one job per batch and calls no model", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW, { assignBatchSize: 2 });
    for (const id of ["e1", "e2", "e3"]) t.echo(id);
    t.topic("t1", "Rust release");
    await t.poll(NOW - MINUTE);
    const out = await t.run();
    expect(t.chain.inputs).toHaveLength(0);
    expect(out.jobs).toBe(2);
    expect(out.queued).toBe(3);
    expect(out.unassigned).toBe(3);
    const rows = t.jobs();
    expect(rows.map((r) => r.status)).toEqual(["pending", "pending"]);
    expect(String(rows[0]?.id)).toMatch(/^a[0-9a-f]{24}$/);
    const ids = rows.flatMap((r) => t.request(String(r.id)).echoes.map((e) => e.id)).sort();
    expect(ids).toEqual(["e1", "e2", "e3"]);
    expect(t.request(String(rows[0]?.id)).topics.map((x) => x.id)).toEqual(["t1"]);
    // A second run in time makes no new job for the same echoes.
    const again = await t.run(NOW + 5 * MINUTE);
    expect(again.jobs ?? 0).toBe(0);
    expect(t.jobs()).toHaveLength(2);
    expect(t.chain.inputs).toHaveLength(0);
  });

  test("a valid answer places its echoes on the next run, written like a chain's", async () => {
    const t = setup();
    t.echo("e1");
    t.echo("e2");
    t.topic("t1", "Rust release");
    await t.poll(NOW - MINUTE);
    await t.run();
    const id = String(t.jobs()[0]?.id);
    await t.answer(id, {
      assignments: [
        { echoId: "e1", topicId: "t1" },
        { echoId: "e2", newTopic: { name: "Rust e2 release" } },
      ],
    });
    await t.poll(NOW + 50 * MINUTE);
    const out = await t.run(NOW + 60 * MINUTE, "20261119T0600");
    expect(out.answeredJobs).toBe(1);
    expect(out.assigned).toBe(2);
    expect(out.newTopics).toBe(1);
    const p = t.placed();
    expect(p.e1).toBe("t1");
    expect(p.e2).not.toBeNull();
    expect(t.jobs()[0]?.status).toBe("used");
    expect(t.jobs()[0]?.used_slot).toBe("20261119T0600");
    expect(t.calls()).toEqual([{ provider: "local-agent", outcome: "ok" }]);
    expect(t.chain.inputs).toHaveLength(0);
  });

  test("an answer naming a topic merged since, or not offered, places nothing for that echo", async () => {
    const t = setup({ withChain: false });
    t.echo("e1");
    t.echo("e2");
    t.topic("t1", "Rust release");
    t.topic("t2", "Rust compiler");
    await t.poll(NOW - MINUTE);
    await t.run();
    const id = String(t.jobs()[0]?.id);
    t.topic("t9", "Somewhere else");
    t.sqlite.run("UPDATE topics SET merged_into = 't9' WHERE id = 't1'");
    await t.answer(id, {
      assignments: [
        { echoId: "e1", topicId: "t1" },
        { echoId: "e2", topicId: "t9" },
      ],
    });
    const out = await t.run(NOW + 60 * MINUTE, "20261119T0600");
    expect(out.rejected).toBe(2);
    expect(t.placed()).toEqual({ e1: null, e2: null });
    expect(t.jobs()[0]?.status).toBe("rejected");
    expect(t.calls()).toEqual([{ provider: "local-agent", outcome: "invalid" }]);
  });

  test("a job past queueFallbackMinutes expires and its echoes go down the chain", async () => {
    const t = setup();
    t.echo("e1");
    await t.poll(NOW - MINUTE);
    await t.run();
    // The runner keeps polling but never answers.
    await t.poll(NOW + 30 * MINUTE);
    const out = await t.run(NOW + 31 * MINUTE, "20261119T0600");
    expect(t.jobs()[0]?.status).toBe("expired");
    // Expired, then queued again: the queue is still on.
    expect(out.jobs).toBe(1);
    expect(t.calls()).toEqual([{ provider: "local-agent", outcome: "error" }]);
  });

  test("with the runner away, pending jobs expire and the chain places their echoes", async () => {
    const t = setup();
    t.echo("e1");
    await t.poll(NOW - MINUTE);
    await t.run();
    const out = await t.run(NOW + 60 * MINUTE, "20261119T0600");
    expect(t.jobs()[0]?.status).toBe("expired");
    expect(out.jobs ?? 0).toBe(0);
    expect(t.chain.inputs.map((i) => i.echoes.map((e) => e.id))).toEqual([["e1"]]);
    expect(t.placed().e1).not.toBeNull();
  });

  test("a failed job expires at once and its echoes go down the chain", async () => {
    const t = setup();
    t.echo("e1");
    await t.poll(NOW - MINUTE);
    await t.run();
    t.sqlite.run("UPDATE assign_jobs SET status = 'failed'");
    // The runner is away now, so the chain takes the echo.
    const out = await t.run(NOW + 40 * MINUTE, "20261119T0600");
    expect(out.assigned).toBe(1);
    expect(t.jobs()[0]?.status).toBe("expired");
  });

  test("a poll that did not ask for assign jobs leaves the assign queue off", async () => {
    const t = setup();
    t.echo("e1");
    await t.poll(NOW - MINUTE, false);
    const out = await t.run();
    expect(t.jobs()).toHaveLength(0);
    expect(out.assigned).toBe(1);
  });

  test("with no chain and the queue off, the step is skipped but still uses a ready answer", async () => {
    const t = setup({ withChain: false });
    t.echo("e1");
    const id = await createAssignJob(
      t.orm,
      t.blobs,
      { slot: SLOT, promptVersion: VERSION, now: NOW },
      { echoes: [{ id: "e1", title: "Rust e1 release" }], topics: [] },
    );
    await t.answer(id, { assignments: [{ echoId: "e1", newTopic: { name: "Rust e1" } }] });
    const out = await t.run(NOW + 60 * MINUTE, "20261119T0600");
    expect(out.assigned).toBe(1);
    expect(out.skipped).toBe(true);
  });
});

describe("runModel with the assign queue", () => {
  const none = () => undefined;
  const queue = { name: "local-agent", baseUrl: QUEUE_URL, model: "local" };
  test("the queue entry gives assignQueue, and the chain is the rest", () => {
    const m = runModel(
      null,
      { assignProviders: [queue], summarizeProviders: [] },
      none,
      fetch,
      PROMPTS,
    );
    expect(m.assignQueue).toEqual({ name: "local-agent", promptVersion: VERSION });
    expect(m.assign).toBeNull();
    expect(
      runModel(null, { assignProviders: [queue], summarizeProviders: [] }, none, fetch).assignQueue,
    ).toBeNull();
  });
});

describe("the jobs API with assign jobs", () => {
  function api() {
    const { sqlite, db } = migratedDatabase();
    const orm = drizzleOver(db);
    const { blobs, store } = memoryBlobs();
    const config = pipelineConfig({ BD_JOBS_TOKEN: TOKEN });
    const summarize = config.prompts?.versions?.summarize ?? "";
    const assign = config.prompts?.versions?.assign ?? "";
    const pipeline = createPipeline({ db, clock: { now: () => NOW }, blobs }, config);
    const call = (path: string, init: RequestInit = {}) =>
      pipeline.fetch(
        new Request(`https://bd.test${path}`, {
          ...init,
          headers: { authorization: `Bearer ${TOKEN}`, ...init.headers },
        }),
      );
    return { sqlite, orm, blobs, store, summarize, assign, call };
  }

  test("assign jobs go only to a runner that asks with the current assign version", async () => {
    const t = api();
    const id = await createAssignJob(
      t.orm,
      t.blobs,
      { slot: SLOT, promptVersion: t.assign, now: NOW - MINUTE },
      { echoes: [{ id: "e1", title: "A headline" }], topics: [] },
    );
    const plain = (await (await t.call(`/__jobs?prompt=${t.summarize}`)).json()) as {
      jobs: unknown[];
    };
    expect(plain.jobs).toEqual([]);
    expect(JSON.parse(t.store.get(LAST_POLL_KEY) ?? "{}").assignPromptVersion).toBeUndefined();
    const both = (await (
      await t.call(`/__jobs?prompt=${t.summarize}&assign=${t.assign}`)
    ).json()) as { assignPromptVersion: string; jobs: { id: string; task: string }[] };
    expect(both.assignPromptVersion).toBe(t.assign);
    expect(both.jobs.map((j) => [j.id, j.task])).toEqual([[id, "assign"]]);
    expect(JSON.parse(t.store.get(LAST_POLL_KEY) ?? "{}").assignPromptVersion).toBe(t.assign);
  });

  test("an answer to an assign job is stored once; a second post is refused", async () => {
    const t = api();
    const id = await createAssignJob(
      t.orm,
      t.blobs,
      { slot: SLOT, promptVersion: t.assign, now: NOW - MINUTE },
      { echoes: [{ id: "e1", title: "A headline" }], topics: [] },
    );
    const body = JSON.stringify({ answer: { assignments: [] }, model: "claude-code" });
    const post = () =>
      t.call(`/__jobs/${id}`, {
        method: "POST",
        body,
        headers: { "content-type": "application/json" },
      });
    expect((await post()).status).toBe(200);
    expect((await post()).status).toBe(409);
    const row = t.sqlite.query("SELECT status, model FROM assign_jobs WHERE id = ?1").get(id);
    expect(row).toEqual({ status: "answered", model: "claude-code" });
    expect(
      (await t.call("/__jobs/a000000000000000000000000", { method: "POST", body })).status,
    ).toBe(404);
  });

  test("queue-silent is raised for assign when its chain starts with the queue and no assign poll came", async () => {
    const t = api();
    await t.blobs.put(LAST_POLL_KEY, JSON.stringify({ at: NOW, promptVersion: t.summarize }));
    const out = await alerts(
      t.orm,
      NOW,
      {
        runIntervalMinutes: 60,
        alertMissedRuns: 3,
        alertVerdictWaitDays: 7,
        assignProviders: [{ name: "local-agent", baseUrl: QUEUE_URL, model: "local" }],
      },
      { blobs: t.blobs, promptVersion: t.summarize, assignPromptVersion: t.assign },
    );
    expect(
      out
        .filter((a) => a.kind === "queue-silent")
        .map((a) => "promptVersion" in a && a.promptVersion),
    ).toEqual([t.assign]);
  });
});
