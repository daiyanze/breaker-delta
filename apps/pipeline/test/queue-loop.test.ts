/**
 * The whole job queue loop (ADR 0025, #457), in process: a run makes a job,
 * the runner (`apps/local/jobs.ts`, `pollOnce`) asks the pipeline's real
 * `/__jobs` for it, answers it with the judge's fake driver in place of the
 * bridge, posts the answer, and the next run publishes it under the queue
 * entry's name. Only the agent CLI is left out; the bridge has its own
 * tests. The echoes are made-up headlines (invariant 6).
 */
import { expect, test } from "bun:test";
import { QUEUE_URL } from "@bd/contracts";
import { slotStart } from "@bd/core";
import { drizzleOver } from "@bd/db";
import { fakeDriver } from "@bd/judge";
import { pollOnce } from "../../local/jobs.ts";
import { createPipeline, pipelineConfig } from "../src/core/app.ts";
import { commitStep } from "../src/core/commit.ts";
import { runModel } from "../src/core/model.ts";
import { runSlot } from "../src/core/runner.ts";
import { selectStep } from "../src/core/select.ts";
import { changeSettings, readSettings } from "../src/core/settings.ts";
import { summarizeStep } from "../src/core/summarize.ts";
import { validateStep } from "../src/core/validate.ts";
import { memoryBlobs, migratedDatabase, NOW, SLOT } from "./helpers.ts";

const TOKEN = "fake-jobs-token-for-tests";
const NEXT = "20261119T0600";

test("a job goes out through /__jobs, comes back, and is published at the next run", async () => {
  const { db, sqlite } = migratedDatabase();
  const orm = drizzleOver(db);
  const { blobs } = memoryBlobs();
  let now = NOW;
  const config = pipelineConfig({ BD_JOBS_TOKEN: TOKEN });
  const pipeline = createPipeline({ db, clock: { now: () => now }, blobs }, config);
  await changeSettings(orm, NOW, {
    summarizeProviders: [{ name: "local-agent", baseUrl: QUEUE_URL, model: "local" }],
  });
  const wave = (slot: string, ids: string[]) => {
    sqlite.run(
      `INSERT OR IGNORE INTO topics (id, slug, name, state, created_at, formed_at)
       VALUES ('t1', 't1', 'Topic t1 launch', 'up', 0, ?1)`,
      [slotStart(SLOT)],
    );
    sqlite.run(
      `INSERT INTO wave_points (slot, topic_id, state, height, rank, source_count, echo_count)
       VALUES (?1, 't1', 'up', 10, 1, 3, 3)`,
      [slot],
    );
    for (const [i, id] of ids.entries())
      sqlite.run(
        `INSERT INTO echoes (id, url, group_id, title, first_seen_at, first_slot, topic_id)
         VALUES (?1, ?2, ?3, 'A headline', ?4, ?5, 't1')`,
        [id, `https://x.test/${id}`, `g${i}`, slotStart(slot) + i, slot],
      );
  };
  const run = async (slot: string) => {
    const { settings } = await readSettings(orm, now);
    const model = runModel(null, settings, () => undefined, fetch, config.prompts);
    expect(model.summarize).toBeNull();
    return runSlot(
      orm,
      () => now,
      slot,
      [
        selectStep(),
        summarizeStep({ driver: model.summarize, blobs, queue: model.summarizeQueue ?? null }),
        validateStep({ blobs }),
        commitStep({ blobs, groups: [] }),
      ],
      { maxAttempts: 1, leaseMs: 60_000 },
    );
  };
  const runner = {
    config: {
      url: "https://bd.test",
      token: TOKEN,
      access: null,
      pollMs: 60_000,
      model: "claude-code",
    },
    driver: fakeDriver(),
    promptVersion: config.prompts?.versions?.summarize ?? null,
    callMs: 240_000,
    now: () => now,
    fetch: ((input: string | URL | Request, init?: RequestInit) =>
      pipeline.fetch(new Request(String(input), init))) as typeof fetch,
    log: () => {},
  };

  // The runner polls first, so the queue is on for the run.
  expect(await pollOnce(runner)).toEqual({ reached: true, answered: 0, failed: 0, refused: 0 });
  wave(SLOT, ["e1", "e2", "e3"]);
  now = NOW + 60_000;
  await run(SLOT);
  expect(sqlite.query("SELECT status FROM model_jobs").all()).toEqual([{ status: "pending" }]);

  now = NOW + 5 * 60_000;
  expect(await pollOnce(runner)).toEqual({ reached: true, answered: 1, failed: 0, refused: 0 });
  expect(sqlite.query("SELECT status, model FROM model_jobs").all()).toEqual([
    { status: "answered", model: "claude-code" },
  ]);

  wave(NEXT, ["e4"]);
  now = NOW + 60 * 60_000;
  const outcome = await run(NEXT);
  expect(outcome.status).toBe("done");
  expect(sqlite.query("SELECT status FROM model_jobs").all()).toEqual([{ status: "used" }]);
  expect(sqlite.query("SELECT writer, model FROM summaries").all()).toEqual([
    { writer: "local-agent", model: "claude-code" },
  ]);
});
