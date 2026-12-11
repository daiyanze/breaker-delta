/**
 * The jobs API (ADR 0025, decision 4; #457) and the queue alerts (decision
 * 7): `/__jobs` exists only with `BD_JOBS_TOKEN`, hands out pending jobs of
 * the current prompt version, records valid polls, and accepts one answer
 * or failure per job, under its own blob key. The requests are made-up
 * headlines, not fetched text (invariant 6); the token is an obviously
 * fake value.
 */
import { describe, expect, test } from "bun:test";
import { QUEUE_URL } from "@bd/contracts";
import { drizzleOver } from "@bd/db";
import { fakeSummarize } from "@bd/judge";
import { alerts, QUEUE_MISS_MIN } from "../src/core/alerts.ts";
import { createPipeline, pipelineConfig } from "../src/core/app.ts";
import { JOBS_PER_POLL, MAX_POST_BYTES } from "../src/core/jobs-api.ts";
import { alertKey } from "../src/core/mail/alert-mail.ts";
import { createJob, jobAnswerKey, LAST_POLL_KEY } from "../src/core/queue.ts";
import { changeSettings } from "../src/core/settings.ts";
import { memoryBlobs, migratedDatabase, NOW, SLOT } from "./helpers.ts";

const TOKEN = "fake-jobs-token-for-tests";
const MINUTE = 60_000;

function setup(vars: Record<string, string | undefined> = { BD_JOBS_TOKEN: TOKEN }) {
  const { sqlite, db } = migratedDatabase();
  const orm = drizzleOver(db);
  const { blobs, store } = memoryBlobs();
  let now = NOW;
  const config = pipelineConfig(vars);
  const version = config.prompts?.versions?.summarize ?? null;
  const pipeline = createPipeline({ db, clock: { now: () => now }, blobs }, config);
  const call = (path: string, init: RequestInit = {}, token: string | null = TOKEN) =>
    pipeline.fetch(
      new Request(`https://bd.test${path}`, {
        ...init,
        headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...init.headers },
      }),
    );
  const job = async (topicId: string, promptVersion = version, at = now) => {
    await createJob(
      orm,
      blobs,
      { topicId, reason: "formed", slot: SLOT, promptVersion, now: at },
      {
        name: `Topic ${topicId}`,
        echoes: [{ id: "e1", title: "A headline" }],
        languages: ["en"],
        first: true,
      },
    );
    const row = sqlite.query("SELECT id FROM model_jobs WHERE topic_id = ?1").get(topicId) as {
      id: string;
    };
    return row.id;
  };
  const poll = (prompt = version) => call(`/__jobs?prompt=${encodeURIComponent(String(prompt))}`);
  const post = (id: string, body: unknown) =>
    call(`/__jobs/${id}`, {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "content-type": "application/json" },
    });
  const row = (id: string) =>
    sqlite.query("SELECT * FROM model_jobs WHERE id = ?1").get(id) as Record<string, unknown>;
  const answer = () =>
    fakeSummarize({
      name: "n",
      echoes: [{ id: "e1", title: "t" }],
      languages: ["en"],
      first: true,
    });
  return {
    sqlite,
    orm,
    blobs,
    store,
    version,
    call,
    job,
    poll,
    post,
    row,
    answer,
    at: (ms: number) => {
      now = ms;
    },
  };
}

describe("/__jobs token", () => {
  test("with no BD_JOBS_TOKEN configured, the routes do not exist", async () => {
    const t = setup({});
    expect((await t.call("/__jobs")).status).toBe(404);
    expect((await t.call("/__jobs?prompt=x", {}, null)).status).toBe(404);
  });

  test("no token or a wrong one is a 404, as /__report", async () => {
    const t = setup();
    expect((await t.call("/__jobs", {}, null)).status).toBe(404);
    expect((await t.call("/__jobs", {}, "wrong-token")).status).toBe(404);
    expect(
      (await t.call("/__jobs/j000000000000000000000000", { method: "POST" }, null)).status,
    ).toBe(404);
  });

  test("other methods and paths under /__jobs are 404", async () => {
    const t = setup();
    expect((await t.call("/__jobs", { method: "POST" })).status).toBe(404);
    expect((await t.call("/__jobs/not-an-id", { method: "POST", body: "{}" })).status).toBe(404);
    expect((await t.call("/__jobs/j000000000000000000000000")).status).toBe(404);
  });

  test("the report token does not open the jobs API, nor the jobs token the report", async () => {
    const t = setup({ REPORT_TOKEN: "fake-report-token", BD_JOBS_TOKEN: TOKEN });
    expect((await t.call(`/__jobs?prompt=${t.version}`, {}, "fake-report-token")).status).toBe(404);
    expect((await t.call("/__report", {}, TOKEN)).status).toBe(404);
    expect((await t.poll()).status).toBe(200);
  });
});

describe("GET /__jobs", () => {
  test("the pending jobs of the current prompt version, with their requests; the poll is recorded", async () => {
    const t = setup();
    const id = await t.job("t1");
    const res = await t.poll();
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      promptVersion: string;
      jobs: { id: string; request: { echoes: { id: string }[] } }[];
    };
    expect(body.promptVersion).toBe(String(t.version));
    expect(body.jobs.map((j) => j.id)).toEqual([id]);
    expect(body.jobs[0]?.request.echoes.map((e) => e.id)).toEqual(["e1"]);
    expect(JSON.parse(t.store.get(LAST_POLL_KEY) ?? "")).toEqual({
      at: NOW,
      promptVersion: t.version,
    });
  });

  test("another prompt version gets no jobs, and its poll is not recorded", async () => {
    const t = setup();
    await t.job("t1");
    const body = (await (await t.poll("summarize-v0")).json()) as {
      promptVersion: string;
      jobs: unknown[];
    };
    expect(body).toEqual({ promptVersion: String(t.version), jobs: [] });
    expect(t.store.has(LAST_POLL_KEY)).toBe(false);
  });

  test("expired, answered and other-version jobs are left out; at most JOBS_PER_POLL", async () => {
    const t = setup();
    await t.job("old", t.version, NOW - 31 * MINUTE);
    await t.job("v1", "summarize-v0");
    const done = await t.job("done");
    t.sqlite.run("UPDATE model_jobs SET status = 'used' WHERE id = ?1", [done]);
    for (let i = 0; i < JOBS_PER_POLL + 2; i++)
      await t.job(`t${i}`, t.version, NOW - (20 - i) * MINUTE);
    const body = (await (await t.poll()).json()) as { jobs: { id: string }[] };
    expect(body.jobs).toHaveLength(JOBS_PER_POLL);
    const ids = new Set(body.jobs.map((j) => j.id));
    for (const topic of ["old", "v1", "done"]) {
      const row = t.sqlite.query("SELECT id FROM model_jobs WHERE topic_id = ?1").get(topic) as {
        id: string;
      };
      expect(ids.has(row.id)).toBe(false);
    }
  });
});

test("old-version jobs never crowd out current ones", async () => {
  const t = setup();
  for (let i = 0; i < JOBS_PER_POLL * 3; i++)
    await t.job(`old${i}`, "summarize-v0", NOW - 20 * MINUTE + i);
  const current = await t.job("now");
  const body = (await (await t.poll()).json()) as { jobs: { id: string }[] };
  expect(body.jobs.map((j) => j.id)).toEqual([current]);
});

test("a job whose request retention removed is not handed out", async () => {
  const t = setup();
  await t.job("t1");
  for (const key of [...t.store.keys()]) if (key.includes("/jobs/")) t.store.delete(key);
  const body = (await (await t.poll()).json()) as { jobs: unknown[] };
  expect(body.jobs).toEqual([]);
});

describe("POST /__jobs/<id>", () => {
  test("an answer is stored under its own key and the job is answered", async () => {
    const t = setup();
    const id = await t.job("t1");
    t.at(NOW + 5 * MINUTE);
    const res = await t.post(id, { answer: t.answer(), model: "claude-opus-5-5" });
    expect(res.status).toBe(200);
    const row = t.row(id);
    expect(row).toMatchObject({
      status: "answered",
      model: "claude-opus-5-5",
      answered_at: NOW + 5 * MINUTE,
    });
    const key = jobAnswerKey(SLOT, id, String(row.answer_id));
    expect(JSON.parse(t.store.get(key) ?? "").model).toBe("claude-opus-5-5");
  });

  test("the reported model is checked before it is stored", async () => {
    const t = setup();
    const id = await t.job("t1");
    await t.post(id, { answer: t.answer(), model: "<img src=x>" });
    expect(t.row(id).model).toBe("unknown");
  });

  test("a second post is refused, and the accepted answer's key stays the row's", async () => {
    const t = setup();
    const id = await t.job("t1");
    await t.post(id, { answer: t.answer(), model: "first" });
    const accepted = t.row(id).answer_id;
    const res = await t.post(id, { answer: { replaced: true }, model: "second" });
    expect(res.status).toBe(409);
    expect(t.row(id).answer_id).toBe(accepted);
    expect(JSON.parse(t.store.get(jobAnswerKey(SLOT, id, String(accepted))) ?? "").model).toBe(
      "first",
    );
  });

  test("a failure code marks the job failed", async () => {
    const t = setup();
    const id = await t.job("t1");
    expect((await t.post(id, { failed: "timeout" })).status).toBe(200);
    expect(t.row(id)).toMatchObject({ status: "failed", answer_id: null });
  });

  test("a job past queueFallbackMinutes takes no answer", async () => {
    const t = setup();
    const id = await t.job("t1");
    t.at(NOW + 31 * MINUTE);
    expect((await t.post(id, { answer: t.answer(), model: "m" })).status).toBe(409);
    expect(t.row(id).status).toBe("pending");
    await changeSettings(t.orm, NOW, { queueFallbackMinutes: 60 });
    expect((await t.post(id, { answer: t.answer(), model: "m" })).status).toBe(200);
  });

  test("bad bodies are refused without touching the job", async () => {
    const t = setup();
    const id = await t.job("t1");
    for (const body of [
      "not json",
      [],
      { answer: {} },
      { answer: {}, model: 3 },
      { answer: {}, model: "m", extra: 1 },
      { failed: "because" },
    ]) {
      expect((await t.post(id, body)).status).toBe(400);
    }
    expect(t.row(id).status).toBe("pending");
    expect((await t.post("j000000000000000000000000", { failed: "timeout" })).status).toBe(404);
  });

  test("a body over MAX_POST_BYTES is refused", async () => {
    const t = setup();
    const id = await t.job("t1");
    const res = await t.post(id, { answer: "x".repeat(MAX_POST_BYTES), model: "m" });
    expect(res.status).toBe(413);
    expect(t.row(id).status).toBe("pending");
  });

  test("a body with no Content-Length over the limit is refused while it streams", async () => {
    const t = setup();
    const id = await t.job("t1");
    const big = new TextEncoder().encode(`{"answer":"${"x".repeat(MAX_POST_BYTES)}","model":"m"}`);
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < big.length; i += 4096) c.enqueue(big.slice(i, i + 4096));
        c.close();
      },
    });
    const res = await t.call(`/__jobs/${id}`, {
      method: "POST",
      body,
      duplex: "half",
    } as RequestInit);
    expect(res.status).toBe(413);
    expect(t.row(id).status).toBe("pending");
  });

  test("errors hold a code only, never the posted text", async () => {
    const t = setup();
    const id = await t.job("t1");
    const res = await t.post(id, '{"answer": "a secret headline", "model": 1}');
    expect(await res.text()).not.toContain("headline");
  });
});

describe("queue alerts", () => {
  const base = {
    runIntervalMinutes: 60,
    alertMissedRuns: 3,
    alertVerdictWaitDays: 3,
    queueFallbackMinutes: 30,
  };
  const queueFirst = [{ name: "local-agent", baseUrl: QUEUE_URL, model: "local" }];

  test("with the queue first and no valid poll, queue-silent; none without the queue", async () => {
    const t = setup();
    const input = { blobs: t.blobs, promptVersion: t.version };
    const on = { ...base, summarizeProviders: queueFirst };
    expect(await alerts(t.orm, NOW, on, input)).toEqual([
      { kind: "queue-silent", lastPollAt: null, promptVersion: t.version, since: NOW },
    ]);
    expect(await alerts(t.orm, NOW, { ...base, summarizeProviders: [] }, input)).toEqual([]);
    expect(await alerts(t.orm, NOW, on)).toEqual([]);
  });

  test("a recent valid poll clears it; an old one or another version does not", async () => {
    const t = setup();
    const input = { blobs: t.blobs, promptVersion: t.version };
    const on = { ...base, summarizeProviders: queueFirst };
    await t.poll();
    expect(await alerts(t.orm, NOW + 10 * MINUTE, on, input)).toEqual([]);
    const late = await alerts(t.orm, NOW + 31 * MINUTE, on, input);
    expect(late).toEqual([
      { kind: "queue-silent", lastPollAt: NOW, promptVersion: t.version, since: NOW + 30 * MINUTE },
    ]);
    expect(alertKey(late[0] as never)).toBe(`queue-silent:${t.version}:${NOW}`);
    // A new prompt version the runner has not caught up with is a new alert.
    const newer = await alerts(t.orm, NOW + 31 * MINUTE, on, {
      ...input,
      promptVersion: "summarize-v9",
    });
    expect(alertKey(newer[0] as never)).toBe("queue-silent:summarize-v9:never");
    await t.blobs.put(LAST_POLL_KEY, JSON.stringify({ at: NOW, promptVersion: "summarize-v0" }));
    expect((await alerts(t.orm, NOW + MINUTE, on, input))[0]).toMatchObject({ lastPollAt: null });
  });

  test("more than half of the day's ended jobs missed raises queue-misses", async () => {
    const t = setup();
    await t.poll();
    const input = { blobs: t.blobs, promptVersion: t.version };
    const on = { ...base, summarizeProviders: queueFirst };
    const statuses = ["expired", "failed", "rejected", "used"];
    for (const [i, status] of statuses.entries()) {
      const id = await t.job(`t${i}`);
      t.sqlite.run("UPDATE model_jobs SET status = ?2 WHERE id = ?1", [id, status]);
    }
    expect(statuses).toHaveLength(QUEUE_MISS_MIN);
    const found = await alerts(t.orm, NOW + MINUTE, on, input);
    expect(found).toEqual([
      { kind: "queue-misses", day: "20261119", missed: 3, ended: 4, since: NOW + MINUTE },
    ]);
    // Half or fewer: none.
    const id = await t.job("t9");
    t.sqlite.run("UPDATE model_jobs SET status = 'used' WHERE id = ?1", [id]);
    const again = await t.job("t10");
    t.sqlite.run("UPDATE model_jobs SET status = 'used' WHERE id = ?1", [again]);
    expect(await alerts(t.orm, NOW + MINUTE, on, input)).toEqual([]);
  });

  test("alertQueueMissMin sets how many ended jobs a day needs before queue-misses", async () => {
    const t = setup();
    await t.poll();
    const input = { blobs: t.blobs, promptVersion: t.version };
    for (const [i, status] of ["expired", "failed", "rejected", "used"].entries()) {
      const id = await t.job(`t${i}`);
      t.sqlite.run("UPDATE model_jobs SET status = ?2 WHERE id = ?1", [id, status]);
    }
    const raised = (alertQueueMissMin: number) =>
      alerts(
        t.orm,
        NOW + MINUTE,
        { ...base, summarizeProviders: queueFirst, alertQueueMissMin },
        input,
      );
    expect(await raised(5)).toEqual([]);
    expect((await raised(2)).map((a) => a.kind)).toEqual(["queue-misses"]);
  });
});

test("the queue-misses query reads by an index, not the whole table", () => {
  const { sqlite } = migratedDatabase();
  const plan = JSON.stringify(
    sqlite
      .query(`EXPLAIN QUERY PLAN SELECT COUNT(*) FROM model_jobs WHERE created_at > 0
        AND status IN ('used', 'failed', 'rejected', 'expired')`)
      .all(),
  );
  expect(plan).toContain("model_jobs_created");
});
