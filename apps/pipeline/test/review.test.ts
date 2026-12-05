/** The review step (M4-06, #79) on the step runner, with hand-written sources (no fetched text). */
import { describe, expect, test } from "bun:test";
import { tooLittleEvidenceReason } from "@bd/core";
import { drizzleOver } from "@bd/db";
import { fakeVerdict, type VerdictDriver, type VerdictInput } from "@bd/judge";
import { type ReviewOutput, reviewStep } from "../src/core/review.ts";
import { runSlot } from "../src/core/runner.ts";
import { changeSettings } from "../src/core/settings.ts";
import type { VerificationAdapter } from "../src/sources/verification.ts";
import { migratedDatabase, NOW } from "./helpers.ts";

const DAY = 86_400_000;
const SLOT = "20261205T0500";
const AT = NOW + 16 * DAY;

/** A news source whose results are `items` for every query; `fail` makes it answer 503. */
function newsSource(items: () => string[], fail = () => false) {
  const adapter: VerificationAdapter = {
    sourceId: "test_news",
    format: "json",
    urls: ({ subject }) => [`https://search.test/?q=${encodeURIComponent(subject)}`],
    parse: (body) =>
      (JSON.parse(body) as string[]).map((url, i) => ({
        kind: "news" as const,
        url,
        title: `Report ${i}`,
        publisher: new URL(url).hostname,
        publishedAt: AT - DAY,
      })) as never[],
  };
  const f = (async () =>
    fail()
      ? new Response("down", { status: 503 })
      : Response.json(items())) as unknown as typeof fetch;
  return { adapters: { test_news: adapter }, fetch: f };
}

/** A verdict driver that records its inputs and answers with `answer` (the fake by default). */
function recording(answer: (i: VerdictInput) => unknown = fakeVerdict) {
  const inputs: VerdictInput[] = [];
  let failing = false;
  const driver: VerdictDriver = {
    verdict: async (input) => {
      inputs.push(input);
      if (failing) throw new Error("model down");
      return {
        value: answer(input) as ReturnType<typeof fakeVerdict>,
        provider: "p",
        model: "m",
        promptVersion: null,
        repaired: false,
        calls: [],
      };
    },
  };
  return { driver, inputs, fail: (v: boolean) => (failing = v) };
}

function setup() {
  const { db, sqlite } = migratedDatabase();
  const orm = drizzleOver(db);
  /** A topic with one echo per URL and a prediction due `dueIn` ms from AT (negative: past). */
  const prediction = (id: string, echoUrls: string[], dueIn = -DAY) => {
    sqlite.run(
      "INSERT INTO topics (id, slug, name, state, created_at, formed_at) VALUES (?1, ?1, ?2, 'up', 0, 0)",
      [`t-${id}`, `Topic ${id}`],
    );
    for (const [i, url] of echoUrls.entries()) {
      sqlite.run(
        `INSERT INTO echoes (id, url, group_id, title, first_seen_at, first_slot, topic_id)
         VALUES (?1, ?2, 'g', 'A headline', 0, 'x', ?3)`,
        [`e-${id}-${i}`, url, `t-${id}`],
      );
    }
    sqlite.run(
      `INSERT INTO predictions (id, topic_id, summary_id, lang, criterion, hash, registered_at, due_at)
       VALUES (?1, ?2, 's', 'en', 'Another source reports it.', 'h', ?3, ?4)`,
      [id, `t-${id}`, AT - 15 * DAY, AT + dueIn],
    );
  };
  const run = async (
    deps: Parameters<typeof reviewStep>[0],
    slot = SLOT,
    now = AT,
  ): Promise<ReviewOutput> => {
    const outcome = await runSlot(orm, () => now, slot, [reviewStep(deps)], {
      maxAttempts: 1,
      leaseMs: 60_000,
    });
    expect(outcome.status).toBe("done");
    const row = sqlite
      .query("SELECT output FROM run_steps WHERE slot = ? AND step = 'review'")
      .get(slot) as { output: string };
    return JSON.parse(row.output);
  };
  const verdicts = () =>
    sqlite
      .query(
        "SELECT prediction_id, outcome, status, lang, reason, evidence_ids, writer FROM verdicts ORDER BY prediction_id",
      )
      .all() as {
      prediction_id: string;
      outcome: string;
      status: string;
      lang: string;
      reason: string;
      evidence_ids: string;
      writer: string | null;
    }[];
  const evidenceRows = () =>
    sqlite.query("SELECT id, prediction_id, url FROM evidence ORDER BY url").all() as {
      id: string;
      prediction_id: string;
      url: string;
    }[];
  return { orm, sqlite, prediction, run, verdicts, evidenceRows };
}

describe("review step", () => {
  test("the system's own echoes are left out: not stored, not offered, not cited", async () => {
    const t = setup();
    t.prediction("p1", ["https://own.test/story", "https://other-own.test/b"]);
    const src = newsSource(() => [
      "http://OWN.test/story/?utm_source=feed",
      "https://news.test/a",
      "https://other-own.test/b",
      "https://news.test/b",
    ]);
    const model = recording((i) => ({
      result: "hit",
      // It also names an echo id it was never offered.
      evidenceIds: ["e-p1-0", ...i.evidence.map((e) => e.id)],
      reason: "It happened.",
    }));
    const out = await t.run({ driver: model.driver, ...src });
    expect(t.evidenceRows().map((r) => r.url)).toEqual([
      "https://news.test/a",
      "https://news.test/b",
    ]);
    expect(model.inputs).toHaveLength(1);
    expect(JSON.stringify(model.inputs)).not.toContain("own.test");
    const [v] = t.verdicts();
    expect(v).toMatchObject({
      outcome: "hit",
      status: "proposed",
      writer: "p",
      reason: "It happened.",
    });
    const offered = model.inputs[0]?.evidence.map((e) => e.id) ?? [];
    expect([...offered].sort()).toEqual(
      t
        .evidenceRows()
        .map((r) => r.id)
        .sort(),
    );
    expect(JSON.parse(v?.evidence_ids ?? "")).toEqual(offered);
    expect(out.reviewed).toEqual([{ predictionId: "p1", outcome: "hit", evidence: 2, cited: 2 }]);
  });

  test("with too little evidence the model is not asked and the verdict is undetermined", async () => {
    const t = setup();
    t.prediction("p1", ["https://own.test/story"]);
    const src = newsSource(() => ["https://own.test/story"]);
    const model = recording(() => ({ result: "hit", evidenceIds: [], reason: "x" }));
    await t.run({ driver: model.driver, ...src });
    expect(model.inputs).toHaveLength(0);
    expect(t.verdicts()).toEqual([
      {
        prediction_id: "p1",
        outcome: "undetermined",
        status: "proposed",
        lang: "en",
        reason: tooLittleEvidenceReason("en", 0, 1),
        evidence_ids: "[]",
        writer: null,
      },
    ]);
  });

  test("fewer cited than reviewMinEvidence is undetermined with code's reason", async () => {
    const t = setup();
    await changeSettings(t.orm, AT - DAY, { reviewMinEvidence: 2 });
    t.prediction("p1", []);
    const src = newsSource(() => ["https://news.test/a", "https://news.test/b"]);
    const model = recording((i) => ({
      result: "miss",
      evidenceIds: [i.evidence[0]?.id],
      reason: "No.",
    }));
    await t.run({ driver: model.driver, ...src });
    const [v] = t.verdicts();
    expect(v?.outcome).toBe("undetermined");
    expect(v?.reason).toBe(tooLittleEvidenceReason("en", 1, 2));
    expect(JSON.parse(v?.evidence_ids ?? "")).toHaveLength(1);
  });

  test("a source that fails gives no evidence and does not fail the step", async () => {
    const t = setup();
    await changeSettings(t.orm, AT - DAY, { fetchRetries: 0 });
    t.prediction("p1", []);
    const src = newsSource(
      () => [],
      () => true,
    );
    const out = await t.run({ driver: recording().driver, ...src });
    expect(out).toMatchObject({ fetched: 1, unread: 1 });
    expect(t.verdicts()[0]?.outcome).toBe("undetermined");
  });

  test("a model that fails leaves the prediction due; the next run reviews it, once", async () => {
    const t = setup();
    t.prediction("p1", []);
    const src = newsSource(() => ["https://news.test/a"]);
    const model = recording();
    model.fail(true);
    expect((await t.run({ driver: model.driver, ...src })).failed).toEqual(["p1"]);
    expect(t.verdicts()).toEqual([]);
    expect(t.evidenceRows()).toEqual([]);
    model.fail(false);
    await t.run({ driver: model.driver, ...src }, "20261205T0600", AT + 3_600_000);
    expect(t.verdicts().map((v) => v.outcome)).toEqual(["partial"]);
    const third = await t.run({ driver: model.driver, ...src }, "20261205T0700", AT + 7_200_000);
    expect(third.reviewed).toEqual([]);
    expect(t.verdicts()).toHaveLength(1);
  });

  test("only due predictions, oldest due first, at most reviewsPerRun", async () => {
    const t = setup();
    await changeSettings(t.orm, AT - DAY, { reviewsPerRun: 2 });
    t.prediction("late", [], -1);
    t.prediction("early", [], -3 * DAY);
    t.prediction("middle", [], -2 * DAY);
    t.prediction("future", [], DAY);
    const src = newsSource(() => ["https://news.test/a"]);
    const out = await t.run({ driver: recording().driver, ...src });
    expect(out.reviewed.map((r) => r.predictionId)).toEqual(["early", "middle"]);
  });

  test("with no review model nothing is fetched or written", async () => {
    const t = setup();
    t.prediction("p1", []);
    let fetched = 0;
    const src = newsSource(() => {
      fetched++;
      return [];
    });
    const out = await t.run({ driver: null, ...src });
    expect(out).toEqual({ reviewed: [], failed: [], fetched: 0, unread: 0, skipped: true });
    expect(fetched).toBe(0);
    expect(t.verdicts()).toEqual([]);
  });
});
