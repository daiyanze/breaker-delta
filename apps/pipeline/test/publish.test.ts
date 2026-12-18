/** The publish step (M1-19, #35): the site's cache purge, through the SiteCache port. */
import { describe, expect, test } from "bun:test";
import { drizzleOver, runSteps } from "@bd/db";
import type { PurgeRequest, SiteCache } from "@bd/ports";
import { createPipeline, pipelineConfig } from "../src/core/app.ts";
import type { CommitOutput } from "../src/core/commit.ts";
import type { ComputeOutput } from "../src/core/compute.ts";
import { boardPublishStep, publishStep } from "../src/core/publish.ts";
import type { Step } from "../src/core/runner.ts";
import { changeSettings } from "../src/core/settings.ts";
import { STEP_NAMES } from "../src/core/steps.ts";
import { memoryBlobs, migratedDatabase, NOW, SLOT } from "./helpers.ts";

/** A site that records each purge and fails the first `failures` calls. */
function recordingSite(failures = 0, purged = 0) {
  const calls: PurgeRequest[] = [];
  const site: SiteCache = {
    async purge(request) {
      calls.push(request);
      if (calls.length <= failures) throw new Error(`site unreachable (call ${calls.length})`);
      return { purged };
    },
  };
  return { site, calls };
}

/** Stands in for the commit step: its output is what publish reads. */
const commit = (output: CommitOutput): Step => ({ name: "commit", run: async () => output });

function setup(stepMaxAttempts?: number) {
  const { db } = migratedDatabase();
  const orm = drizzleOver(db);
  const tick = async (steps: Step[]) => {
    if (stepMaxAttempts !== undefined) await changeSettings(orm, NOW, { stepMaxAttempts });
    const pipeline = createPipeline(
      { db, clock: { now: () => NOW }, blobs: memoryBlobs().blobs },
      pipelineConfig({}),
      steps,
    );
    return pipeline.tick();
  };
  const stepRow = () =>
    orm
      .select()
      .from(runSteps)
      .all()
      .then((rows) => rows.find((r) => r.step === "publish"));
  return { tick, stepRow };
}

const COMMITTED: CommitOutput = { published: ["t1", "t2"], formed: ["t2"], discarded: ["t3"] };

describe("publish", () => {
  test("the site receives the slot and the topics commit changed, ids only", async () => {
    const t = setup();
    const { site, calls } = recordingSite(0, 4);
    const outcome = await t.tick([commit(COMMITTED), publishStep({ site })]);
    expect(outcome).toMatchObject({ slot: SLOT, status: "done" });
    expect(calls).toEqual([{ slot: SLOT, topicIds: ["t1", "t2", "t3"] }]);
    const row = await t.stepRow();
    expect(row).toMatchObject({ status: "done", attempts: 1 });
    expect(JSON.parse(row?.output ?? "null")).toEqual({ topics: 3, purged: 4 });
  });

  test("a topic in both lists is named once", async () => {
    const t = setup();
    const { site, calls } = recordingSite();
    const both: CommitOutput = { published: ["t1"], formed: [], discarded: ["t1", "t2"] };
    await t.tick([commit(both), publishStep({ site })]);
    expect(calls.map((c) => c.topicIds)).toEqual([["t1", "t2"]]);
  });

  test("the site is called even when no topic changed", async () => {
    const t = setup();
    const { site, calls } = recordingSite();
    const none: CommitOutput = { published: [], formed: [], discarded: [] };
    expect(await t.tick([commit(none), publishStep({ site })])).toMatchObject({ status: "done" });
    expect(calls).toEqual([{ slot: SLOT, topicIds: [] }]);
  });

  test("a failed purge is retried, up to stepMaxAttempts from settings", async () => {
    const t = setup(3);
    const { site, calls } = recordingSite(2);
    expect(await t.tick([commit(COMMITTED), publishStep({ site })])).toMatchObject({
      status: "done",
    });
    expect(calls).toHaveLength(3);
    expect(new Set(calls.map((c) => JSON.stringify(c))).size).toBe(1);
    expect(await t.stepRow()).toMatchObject({ status: "done", attempts: 3, error: null });
  });

  test("a purge that keeps failing fails the run after stepMaxAttempts", async () => {
    const t = setup(2);
    const { site, calls } = recordingSite(5);
    const outcome = await t.tick([commit(COMMITTED), publishStep({ site })]);
    expect(outcome).toMatchObject({
      status: "failed",
      reason: "step publish failed: Error: site unreachable (call 2)",
    });
    expect(calls).toHaveLength(2);
    expect(await t.stepRow()).toMatchObject({ status: "failed", attempts: 2 });
  });

  test("without a commit output the step fails and the site is not called", async () => {
    const t = setup(1);
    const { site, calls } = recordingSite();
    expect(await t.tick([publishStep({ site })])).toMatchObject({ status: "failed" });
    expect(calls).toEqual([]);
  });
});

/** Stands in for the compute step: its output is what publish-board reads. */
const compute = (output: ComputeOutput): Step => ({ name: "compute", run: async () => output });

describe("publish-board (#70)", () => {
  test("after compute, the site receives the slot and the topics that formed or went flat", async () => {
    const t = setup();
    const { site, calls } = recordingSite(0, 2);
    const out: ComputeOutput = {
      topics: 5,
      up: 3,
      formed: ["t1", "t2"],
      wentFlat: ["t2", "t3"],
      events: {
        topics: 0,
        states: { echo: 0, resonance: 0, wave: 0, ebb: 0, closed: 0 },
        written: 0,
      },
    };
    const outcome = await t.tick([compute(out), boardPublishStep({ site })]);
    expect(outcome).toMatchObject({ slot: SLOT, status: "done" });
    expect(calls).toEqual([{ slot: SLOT, topicIds: ["t1", "t2", "t3"] }]);
  });

  test("the site is called when nothing formed or went flat: the heights moved", async () => {
    const t = setup();
    const { site, calls } = recordingSite();
    const out: ComputeOutput = {
      topics: 0,
      up: 0,
      formed: [],
      wentFlat: [],
      events: {
        topics: 0,
        states: { echo: 0, resonance: 0, wave: 0, ebb: 0, closed: 0 },
        written: 0,
      },
    };
    expect(await t.tick([compute(out), boardPublishStep({ site })])).toMatchObject({
      status: "done",
    });
    expect(calls).toEqual([{ slot: SLOT, topicIds: [] }]);
  });

  test("a site that cannot be reached does not fail it: the run goes on to commit", async () => {
    const t = setup(3);
    const { site, calls } = recordingSite(5);
    const out: ComputeOutput = {
      topics: 1,
      up: 1,
      formed: ["t1"],
      wentFlat: [],
      events: {
        topics: 0,
        states: { echo: 0, resonance: 0, wave: 0, ebb: 0, closed: 0 },
        written: 0,
      },
    };
    const after: Step = { name: "after", run: async () => ({ ran: true }) };
    expect(await t.tick([compute(out), boardPublishStep({ site }), after])).toMatchObject({
      status: "done",
    });
    expect(calls).toHaveLength(1);
  });

  test("it runs right after compute, and publish right after commit", () => {
    expect(STEP_NAMES.indexOf("publish-board")).toBe(STEP_NAMES.indexOf("compute") + 1);
    expect(STEP_NAMES.indexOf("publish")).toBe(STEP_NAMES.indexOf("commit") + 1);
  });
});
