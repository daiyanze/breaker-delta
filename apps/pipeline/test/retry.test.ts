/**
 * Retrying a slot from the desk (#453): the runner's reopen, the scan of the
 * groups a slot missed, the whole retry, and the desk's guards. In-memory
 * SQLite, memory blobs and a fake fetch; no fetched text.
 */
import { describe, expect, test } from "bun:test";
import { drizzleOver, runSteps, runs } from "@bd/db";
import type { DeskEditor, SqlValue } from "@bd/ports";
import { eq } from "drizzle-orm";
import { createPipeline } from "../src/core/app.ts";
import { createDeskActions } from "../src/core/desk.ts";
import { pendingRetry, runRetry } from "../src/core/retry.ts";
import { continueRetry, runSlot, type Step } from "../src/core/runner.ts";
import { type RawScan, rawKey, type ScanOutput, scanStep } from "../src/core/scan.ts";
import { changeSettings } from "../src/core/settings.ts";
import { type Adapter, ParseError } from "../src/sources/adapter.ts";
import type { LaunchGroup } from "../src/sources/launch-groups.ts";
import { d1Limited, memoryBlobs, migratedDatabase, NOW, SLOT } from "./helpers.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const OPTIONS = { maxAttempts: 1, leaseMs: 30 * MINUTE };
const editor: DeskEditor = { id: "ed@example.com", method: "access" };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** A fetch that answers per URL, one answer per call in order, and records each call. */
function fakeFetch(answers: Record<string, Response[]>) {
  const calls: string[] = [];
  const f = (async (input: string) => {
    calls.push(input);
    const next = answers[input]?.shift();
    if (!next) throw new Error(`unexpected fetch ${input}`);
    return next;
  }) as unknown as typeof fetch;
  return { f, calls };
}

function group(id: string, members?: string[]): LaunchGroup {
  return {
    id,
    name: id,
    tier: "first_hand",
    radar: { tier: "source", kind: "community", role: "editorial" },
    countsAsOne: members !== undefined,
    // Due only once a day: a retry fetches a missed group whether or not it is due.
    minIntervalMinutes: 1440,
    probeUrl: `https://${id}.test/`,
    ...(members ? { members: members.map((url) => ({ name: url, url })) } : {}),
  };
}

function adapter(id: string): Adapter {
  return {
    groupId: id,
    format: "json",
    urls: (g) => g.members?.map((m) => m.url) ?? [`https://${id}.test/feed`],
    parse: (body) => {
      const data = JSON.parse(body) as { items?: unknown };
      if (!Array.isArray(data.items)) throw new ParseError(`${id}: expected { items }`);
      return data.items.map((n) => ({
        url: `https://${id}.test/${n}`,
        title: `t${n}`,
        publishedAt: null,
        heat: null,
      }));
    },
  };
}

const GROUPS = [group("a"), group("b"), group("c", ["https://c1.test/", "https://c2.test/"])];
const ADAPTERS = { a: adapter("a"), b: adapter("b"), c: adapter("c") };

function setup() {
  const { db, sqlite } = migratedDatabase();
  const orm = drizzleOver(d1Limited(db));
  const memory = memoryBlobs();
  let clock = NOW;
  const scanRows = () =>
    sqlite
      .query("SELECT group_id, ok, error FROM scan_results WHERE slot = ? ORDER BY group_id")
      .all(SLOT) as { group_id: string; ok: number; error: string | null }[];
  const run = () =>
    sqlite.query("SELECT * FROM runs WHERE slot = ?").get(SLOT) as Record<string, unknown>;
  const stepNames = () =>
    (
      sqlite.query("SELECT step, status FROM run_steps WHERE slot = ? ORDER BY step").all(SLOT) as {
        step: string;
        status: string;
      }[]
    ).map((r) => `${r.step}:${r.status}`);
  return {
    db,
    sqlite,
    orm,
    ...memory,
    now: () => clock,
    advance: (ms: number) => {
      clock += ms;
    },
    scanRows,
    run,
    stepNames,
  };
}

type T = ReturnType<typeof setup>;

/** A step after scan that records the scan output it was given. */
function laterStep(name: string, seen: ScanOutput[], fail = false): Step {
  return {
    name,
    async run(ctx) {
      seen.push(ctx.outputs.get("scan") as ScanOutput);
      if (fail) throw new Error(`${name} failed`);
      return { ok: true };
    },
  };
}

/** The first run of the slot: a answers, b fails, c answers in part. */
async function firstRun(t: T, seen: ScanOutput[], failIngest = false) {
  const { f } = fakeFetch({
    "https://a.test/feed": [json({ items: [1] })],
    "https://b.test/feed": [json({}, 500)],
    "https://c1.test/": [json({ items: [2] })],
    "https://c2.test/": [json({}, 404)],
  });
  const scan = scanStep({ blobs: t.blobs, fetch: f, groups: GROUPS, adapters: ADAPTERS });
  const steps = [scan, laterStep("ingest", seen, failIngest)];
  return runSlot(t.orm, t.now, SLOT, steps, { ...OPTIONS, maxAttempts: 1 });
}

const settings = { fetchRetries: 0, fetchRetryDelaySeconds: 0 };

/** Marks the slot's retry as the desk does, at `at` (the desk's own tests drive the action). */
const mark = (t: T, at: number, slot = SLOT) =>
  t.sqlite.run(
    "UPDATE runs SET retries = retries + 1, retried_at = ?, retried_by = ? WHERE slot = ?",
    [at, editor.id, slot],
  );

describe("continueRetry (#453)", () => {
  test("runs the later steps again while the run stays done, then ends the retry", async () => {
    const t = setup();
    const ok: Step[] = [{ name: "ingest", run: async () => ({ n: 1 }) }];
    await runSlot(t.orm, t.now, SLOT, ok, OPTIONS);
    t.advance(10 * MINUTE);
    mark(t, t.now());
    expect(await pendingRetry(t.orm)).toBe(SLOT);
    const seen: string[] = [];
    const watch: Step[] = [{ name: "ingest", run: async () => seen.push(String(t.run().status)) }];
    t.advance(MINUTE);
    expect(await continueRetry(t.orm, t.now, SLOT, watch, OPTIONS)).toEqual({
      status: "done",
      since: NOW + 10 * MINUTE,
    });
    // The site's readers take done runs: the slot never left them.
    expect(seen).toEqual(["done"]);
    expect(t.run()).toMatchObject({ status: "done", finished_at: t.now(), lease_until: null });
    expect(await pendingRetry(t.orm)).toBeNull();
  });

  test("a failed retry of a done run keeps it done and says which step failed", async () => {
    const t = setup();
    const ok: Step[] = [{ name: "ingest", run: async () => ({}) }];
    await runSlot(t.orm, () => NOW - HOUR, "20261119T0400", ok, OPTIONS);
    await runSlot(t.orm, t.now, SLOT, ok, OPTIONS);
    mark(t, NOW + 10 * MINUTE);
    t.advance(11 * MINUTE);
    const failing: Step[] = [
      { name: "ingest", run: async () => Promise.reject(new Error("model chain down")) },
    ];
    const result = await continueRetry(t.orm, t.now, SLOT, failing, OPTIONS);
    expect(result).toMatchObject({ status: "failed", step: "ingest" });
    const latestDone = t.sqlite
      .query("SELECT MAX(slot) AS s FROM runs WHERE status = 'done'")
      .get() as { s: string };
    expect(latestDone.s).toBe(SLOT);
    expect(await pendingRetry(t.orm)).toBeNull();
    const [scan] = await createDeskActions(t.db, { now: t.now }).scans();
    expect(scan).toMatchObject({
      slot: SLOT,
      status: "done",
      retryFailed: "ingest",
      retryable: true,
    });
  });

  test("a retry cut off midway resumes from the step it stopped at, once its lease lapses", async () => {
    const t = setup();
    const calls: string[] = [];
    const step = (name: string): Step => ({ name, run: async () => calls.push(name) });
    const steps = [step("ingest"), step("assign"), step("compute")];
    await runSlot(t.orm, t.now, SLOT, steps, OPTIONS);
    calls.length = 0;
    const since = NOW + 33 * MINUTE;
    mark(t, since);
    // The cut-off attempt: it took the lease and finished ingest, then stopped.
    t.sqlite.run("UPDATE runs SET lease_until = ? WHERE slot = ?", [since + OPTIONS.leaseMs, SLOT]);
    t.sqlite.run("UPDATE run_steps SET finished_at = ? WHERE slot = ? AND step = 'ingest'", [
      since + MINUTE,
      SLOT,
    ]);
    // While its lease holds, nothing else may run it, and the slot is not offered again.
    t.advance(40 * MINUTE);
    expect(await continueRetry(t.orm, t.now, SLOT, steps, OPTIONS)).toEqual({ status: "refused" });
    expect((await createDeskActions(t.db, { now: t.now }).scans())[0]).toMatchObject({
      status: "done",
      retrying: true,
      retryable: false,
    });
    t.advance(30 * MINUTE);
    expect(await continueRetry(t.orm, t.now, SLOT, steps, OPTIONS)).toMatchObject({
      status: "done",
    });
    expect(calls).toEqual(["assign", "compute"]);
    expect(t.run()).toMatchObject({ status: "done", lease_until: null, retries: 1 });
  });

  test("nothing runs for a slot with no pending retry", async () => {
    const t = setup();
    let ran = 0;
    const steps: Step[] = [{ name: "ingest", run: async () => ran++ }];
    expect(await continueRetry(t.orm, t.now, SLOT, steps, OPTIONS)).toEqual({ status: "refused" });
    await runSlot(t.orm, t.now, SLOT, steps, OPTIONS);
    expect(await continueRetry(t.orm, t.now, SLOT, steps, OPTIONS)).toEqual({ status: "refused" });
    expect(ran).toBe(1);
  });
});

describe("runRetry (#453)", () => {
  test("fetches only the groups the slot missed, adds them to the scan, then runs the rest again", async () => {
    const t = setup();
    const seen: ScanOutput[] = [];
    await changeSettings(t.orm, NOW, settings);
    await firstRun(t, seen);
    expect(seen[0]).toMatchObject({ fetched: ["a", "c"], missing: ["b"] });

    t.advance(10 * MINUTE);
    mark(t, t.now());
    const { f, calls } = fakeFetch({ "https://b.test/feed": [json({ items: [5, 6] })] });
    const scan = { blobs: t.blobs, fetch: f, groups: GROUPS, adapters: ADAPTERS };
    const steps = [scanStep(scan), laterStep("ingest", seen)];
    const result = await runRetry(t.orm, t.now, SLOT, scan, steps, OPTIONS);

    expect(result).toMatchObject({ status: "done", tried: ["b"], recovered: ["b"] });
    // a answered, and c answered in part (one dead URL in its bundle): neither is fetched again.
    expect(calls).toEqual(["https://b.test/feed"]);
    // Ingest ran again and was given b.
    expect(seen).toHaveLength(2);
    expect(seen[1]).toMatchObject({ fetched: ["a", "c", "b"], missing: [] });
    const raw = JSON.parse(t.store.get(rawKey(SLOT, "b")) ?? "null") as RawScan;
    expect(raw.fetchedAt).toBe(t.now());
    expect(t.scanRows().map((r) => [r.group_id, r.ok, r.error !== null])).toEqual([
      ["a", 1, false],
      ["b", 1, false],
      ["c", 1, true],
    ]);
    expect(t.run()).toMatchObject({ status: "done", lease_until: null, retries: 1 });
    const scanRow = await t.orm.select().from(runSteps).where(eq(runSteps.step, "scan")).get();
    expect(JSON.parse(scanRow?.output ?? "{}")).toMatchObject({ fetched: ["a", "c", "b"] });
  });

  test("a group still missing keeps its row with the latest error, and the run goes on", async () => {
    const t = setup();
    const seen: ScanOutput[] = [];
    await changeSettings(t.orm, NOW, settings);
    await firstRun(t, seen);
    t.advance(MINUTE);
    mark(t, t.now());
    const { f } = fakeFetch({ "https://b.test/feed": [json({}, 503)] });
    const scan = { blobs: t.blobs, fetch: f, groups: GROUPS, adapters: ADAPTERS };
    const steps = [scanStep(scan), laterStep("ingest", seen)];
    const result = await runRetry(t.orm, t.now, SLOT, scan, steps, OPTIONS);
    expect(result).toMatchObject({ status: "done", tried: ["b"], recovered: [] });
    expect(seen[1]).toMatchObject({ fetched: ["a", "c"], missing: ["b"] });
    expect(t.scanRows().map((r) => [r.group_id, r.ok, r.error])).toEqual([
      ["a", 1, null],
      ["b", 0, "HTTP 503"],
      ["c", 1, "1 of 2 URLs failed; first: HTTP 404"],
    ]);
    expect(t.store.has(rawKey(SLOT, "b"))).toBe(false);
  });

  test("a resumed retry does not fetch again what its first attempt fetched", async () => {
    const t = setup();
    const seen: ScanOutput[] = [];
    await changeSettings(t.orm, NOW, settings);
    await firstRun(t, seen);
    t.advance(10 * MINUTE);
    mark(t, t.now());
    const { f } = fakeFetch({ "https://b.test/feed": [json({ items: [5] })] });
    const scan = { blobs: t.blobs, fetch: f, groups: GROUPS, adapters: ADAPTERS };
    const failing = [scanStep(scan), laterStep("ingest", seen, true)];
    expect((await runRetry(t.orm, t.now, SLOT, scan, failing, OPTIONS)).status).toBe("failed");
    // Asked again: b answered last time, so nothing is fetched.
    t.advance(10 * MINUTE);
    mark(t, t.now());
    const { f: none, calls } = fakeFetch({});
    const again = { ...scan, fetch: none };
    const result = await runRetry(
      t.orm,
      t.now,
      SLOT,
      again,
      [scanStep(again), laterStep("ingest", seen)],
      OPTIONS,
    );
    expect(result).toMatchObject({ status: "done", tried: [], recovered: [] });
    expect(calls).toEqual([]);
  });
});

describe("a retry stopped or failing midway (#453, review of eb27c2b)", () => {
  test("a retry stopped after the missed groups' rows but before the scan row still gives ingest those groups", async () => {
    const t = setup();
    const seen: ScanOutput[] = [];
    await changeSettings(t.orm, NOW, settings);
    await firstRun(t, seen);
    t.advance(10 * MINUTE);
    mark(t, t.now());
    // The stopped attempt: b answered and its row and raw blob were written,
    // then the invocation ended before the scan step's output was rewritten.
    t.sqlite.run(
      "UPDATE scan_results SET ok = 1, error = NULL, item_count = 1 WHERE slot = ? AND group_id = 'b'",
      [SLOT],
    );
    const raw: RawScan = { groupId: "b", slot: SLOT, fetchedAt: t.now(), responses: [] };
    t.store.set(rawKey(SLOT, "b"), JSON.stringify(raw));
    t.advance(MINUTE);
    const { f, calls } = fakeFetch({});
    const scan = { blobs: t.blobs, fetch: f, groups: GROUPS, adapters: ADAPTERS };
    const result = await runRetry(
      t.orm,
      t.now,
      SLOT,
      scan,
      [scanStep(scan), laterStep("ingest", seen)],
      OPTIONS,
    );
    expect(result).toMatchObject({ status: "done", tried: [] });
    expect(calls).toEqual([]);
    expect(seen.at(-1)).toMatchObject({ fetched: ["a", "c", "b"], missing: [] });
  });

  test("a database error saving the scan row still gives ingest the groups whose rows say they answered", async () => {
    const t = setup();
    const seen: ScanOutput[] = [];
    await changeSettings(t.orm, NOW, settings);
    await firstRun(t, seen);
    t.advance(MINUTE);
    mark(t, t.now());
    // The scan row's update (the only UPDATE of run_steps with an output) fails once.
    let failed = false;
    const db = {
      ...t.db,
      async run(query: string, ...params: SqlValue[]) {
        if (!failed && /update "run_steps" set "output"/i.test(query)) {
          failed = true;
          throw new Error("D1_ERROR: storage busy");
        }
        return t.db.run(query, ...params);
      },
    } as typeof t.db;
    const { f } = fakeFetch({ "https://b.test/feed": [json({ items: [5] })] });
    const scan = { blobs: t.blobs, fetch: f, groups: GROUPS, adapters: ADAPTERS };
    const result = await runRetry(
      drizzleOver(db),
      t.now,
      SLOT,
      scan,
      [scanStep(scan), laterStep("ingest", seen)],
      OPTIONS,
    );
    expect(failed).toBe(true);
    expect(result.status).toBe("done");
    expect(seen.at(-1)).toMatchObject({ fetched: ["a", "c", "b"], missing: [] });
  });

  test("a scan that cannot be completed does not hold the retry: the later steps run on the scan as it was", async () => {
    const t = setup();
    const seen: ScanOutput[] = [];
    await changeSettings(t.orm, NOW, settings);
    await firstRun(t, seen);
    t.advance(MINUTE);
    mark(t, t.now());
    const { f } = fakeFetch({ "https://b.test/feed": [json({ items: [5] })] });
    const broken = {
      ...t.blobs,
      put: async () => Promise.reject(new Error("storage down")),
    };
    const scan = { blobs: broken, fetch: f, groups: GROUPS, adapters: ADAPTERS };
    const result = await runRetry(
      t.orm,
      t.now,
      SLOT,
      scan,
      [scanStep(scan), laterStep("ingest", seen)],
      OPTIONS,
    );
    expect(result).toMatchObject({ status: "done", tried: [], recovered: [] });
    expect(seen.at(-1)).toMatchObject({ fetched: ["a", "c"], missing: ["b"] });
    expect(await pendingRetry(t.orm)).toBeNull();
  });
});

describe("a tick and a pending retry (#453)", () => {
  function pipeline(t: T, steps: Step[]) {
    return createPipeline(
      { db: t.db, clock: { now: t.now }, blobs: t.blobs },
      { probeToken: null, reportToken: null, model: null },
      steps,
    );
  }

  test("a tick runs the latest slot's pending retry before the next slot", async () => {
    const t = setup();
    const calls: string[] = [];
    const steps: Step[] = [{ name: "ingest", run: async (ctx) => calls.push(ctx.slot) }];
    const p = pipeline(t, steps);
    expect(await p.tick()).toMatchObject({ slot: SLOT, status: "done" });
    mark(t, NOW + 50 * MINUTE);
    // An hour on: the next slot is due, but the retry of this one goes first.
    t.advance(HOUR);
    expect(await p.tick()).toMatchObject({ slot: SLOT, retried: true, status: "done" });
    expect(await p.tick()).toMatchObject({ slot: "20261119T0600", status: "done" });
    expect(calls).toEqual([SLOT, SLOT, "20261119T0600"]);
  });

  test("while a retry holds the latest slot, a tick starts nothing", async () => {
    const t = setup();
    const steps: Step[] = [{ name: "ingest", run: async () => ({}) }];
    const p = pipeline(t, steps);
    await p.tick();
    mark(t, NOW + 50 * MINUTE);
    t.sqlite.run("UPDATE runs SET lease_until = ? WHERE slot = ?", [NOW + 2 * HOUR, SLOT]);
    t.advance(HOUR);
    expect(await p.tick()).toEqual({
      slot: SLOT,
      started: false,
      reason: "a retry of this slot is running",
    });
    expect(t.sqlite.query("SELECT COUNT(*) AS n FROM runs").get()).toEqual({ n: 1 });
  });
});

describe("the desk's Retry this slot (#453)", () => {
  function desk(t: T) {
    let started = 0;
    const actions = createDeskActions(t.db, { now: t.now }, undefined, undefined, {
      start: () => started++,
    });
    const audits = () =>
      t.sqlite
        .query(
          "SELECT editor, method, action, detail, at FROM desk_audit WHERE action = 'retry_slot'",
        )
        .all() as { editor: string; method: string; detail: string; at: number }[];
    return { actions, started: () => started, audits };
  }

  const addRun = (
    t: T,
    slot: string,
    status: string,
    startedAt: number,
    lease: number | null = null,
  ) =>
    t.sqlite.run(
      "INSERT INTO runs (slot, status, started_at, finished_at, lease_until) VALUES (?, ?, ?, ?, ?)",
      [slot, status, startedAt, status === "running" ? null : startedAt + 1, lease],
    );
  const addScan = (t: T, slot: string, groupId: string, ok: boolean, error: string | null = null) =>
    t.sqlite.run(
      "INSERT INTO scan_results (slot, group_id, ok, item_count, error) VALUES (?, ?, ?, 0, ?)",
      [slot, groupId, ok ? 1 : 0, error],
    );

  test("marks the latest slot's retry, audited with the editor and the groups that did not answer", async () => {
    const t = setup();
    addRun(t, "20261119T0400", "done", NOW - HOUR);
    addRun(t, SLOT, "done", NOW - MINUTE);
    addScan(t, SLOT, "a", true);
    addScan(t, SLOT, "b", false, "HTTP 500");
    addScan(t, SLOT, "c", true, "1 of 2 URLs failed; first: HTTP 404");
    const { actions, started, audits } = desk(t);
    // c answered in part: it counts as fetched, as the Scans tab shows it.
    expect(await actions.retrySlot(editor, SLOT)).toEqual({ kind: "started", groups: 1 });
    expect(started()).toBe(1);
    const [row] = audits();
    expect(row).toMatchObject({
      editor: editor.id,
      method: "access",
      action: "retry_slot",
      at: NOW,
    });
    expect(JSON.parse(row?.detail ?? "{}")).toMatchObject({ slot: SLOT, groups: 1 });
    expect(audits()).toHaveLength(1);
    expect(t.run()).toMatchObject({
      status: "done",
      retries: 1,
      retried_at: NOW,
      retried_by: editor.id,
    });
    expect(await pendingRetry(t.orm)).toBe(SLOT);
    const scans = await actions.scans();
    expect(scans.map((s) => [s.slot, s.retryable, s.retrying])).toEqual([
      [SLOT, false, true],
      ["20261119T0400", false, false],
    ]);
  });

  test("two retries sent at once: one is marked, the other answers running", async () => {
    const t = setup();
    addRun(t, SLOT, "failed", NOW - MINUTE);
    const { actions, started, audits } = desk(t);
    const answers = await Promise.all([
      actions.retrySlot(editor, SLOT),
      actions.retrySlot({ id: "other@example.com", method: "access" }, SLOT),
    ]);
    expect(answers.map((a) => a.kind).sort()).toEqual(["running", "started"]);
    expect(started()).toBe(1);
    expect(audits()).toHaveLength(1);
    expect(t.run()).toMatchObject({ retries: 1 });
  });

  test("two retries at once from the same editor in the same millisecond: one is marked", async () => {
    const t = setup();
    addRun(t, SLOT, "failed", NOW - MINUTE);
    const { actions, started, audits } = desk(t);
    const answers = await Promise.all([
      actions.retrySlot(editor, SLOT),
      actions.retrySlot(editor, SLOT),
    ]);
    expect(answers.map((a) => a.kind).sort()).toEqual(["running", "started"]);
    expect(started()).toBe(1);
    expect(audits()).toHaveLength(1);
  });

  test("a run that is no longer the latest when the mark is written is not marked", async () => {
    const t = setup();
    addRun(t, SLOT, "failed", NOW - MINUTE);
    // The desk read the latest run, then a tick opened the next slot before its mark.
    const inner = t.db;
    let opened = false;
    const db = {
      ...inner,
      async batch(statements: Parameters<typeof inner.batch>[0]) {
        if (!opened) {
          opened = true;
          addRun(t, "20261119T0600", "running", NOW, NOW + HOUR);
        }
        return inner.batch(statements);
      },
    } as typeof inner;
    const actions = createDeskActions(db, { now: t.now });
    expect(await actions.retrySlot(editor, SLOT)).toEqual({ kind: "unknown" });
    expect(t.run()).toMatchObject({ retries: 0 });
    expect(t.sqlite.query("SELECT COUNT(*) AS n FROM desk_audit").get()).toEqual({ n: 0 });
  });

  test("a run that finished at the desk's own clock reading is not marked with nothing pending", async () => {
    const t = setup();
    t.sqlite.run(
      "INSERT INTO runs (slot, status, started_at, finished_at) VALUES (?, 'done', ?, ?)",
      [SLOT, NOW - 10 * MINUTE, NOW],
    );
    addScan(t, SLOT, "b", false, "HTTP 500");
    const { actions, started, audits } = desk(t);
    expect(await actions.retrySlot(editor, SLOT)).toEqual({ kind: "running" });
    expect(t.run()).toMatchObject({ retries: 0, retried_by: null });
    expect(audits()).toEqual([]);
    expect(started()).toBe(0);
  });

  test("an older slot, a slot a runner holds, and a done slot with nothing failed mark nothing", async () => {
    const t = setup();
    addRun(t, "20261119T0400", "failed", NOW - HOUR);
    addRun(t, SLOT, "done", NOW - MINUTE);
    addScan(t, SLOT, "a", true);
    // A missed group switched off at the desk is not fetched by a retry.
    addScan(t, SLOT, "off", false, "HTTP 500");
    t.sqlite.run(
      "INSERT INTO source_groups (id, name, layer, enabled, min_interval_minutes) VALUES ('off', 'off', 'first_hand', 0, 60)",
    );
    const { actions, started, audits } = desk(t);
    expect(await actions.retrySlot(editor, "20261119T0400")).toEqual({ kind: "unknown" });
    expect(await actions.retrySlot(editor, "nope")).toEqual({ kind: "unknown" });
    expect(await actions.retrySlot(editor, SLOT)).toEqual({ kind: "nothing" });
    t.sqlite.run("UPDATE runs SET status = 'running', lease_until = ? WHERE slot = ?", [
      NOW + MINUTE,
      SLOT,
    ]);
    expect(await actions.retrySlot(editor, SLOT)).toEqual({ kind: "running" });
    expect((await actions.scans())[0]?.retryable).toBe(false);
    expect(started()).toBe(0);
    expect(audits()).toEqual([]);
  });

  test("a failed run, or a done run whose last retry failed, is retried with nothing missed", async () => {
    const t = setup();
    addRun(t, SLOT, "failed", NOW - MINUTE);
    addScan(t, SLOT, "a", true);
    const { actions, started } = desk(t);
    expect(await actions.retrySlot(editor, SLOT)).toEqual({ kind: "started", groups: 0 });
    expect(started()).toBe(1);
    // Its retry failed at a later step; the run kept done.
    t.sqlite.run("UPDATE runs SET status = 'done', finished_at = ? WHERE slot = ?", [
      NOW + 1,
      SLOT,
    ]);
    t.sqlite.run(
      "INSERT INTO run_steps (slot, step, status, attempts, finished_at) VALUES (?, 'summarize', 'failed', 1, ?)",
      [SLOT, NOW + 1],
    );
    t.advance(MINUTE);
    expect(await actions.retrySlot(editor, SLOT)).toEqual({ kind: "started", groups: 0 });
  });

  test("at most deskSlotRetriesPerHour retries are marked in any hour", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW, { deskSlotRetriesPerHour: 2 });
    addRun(t, SLOT, "failed", NOW - MINUTE);
    const { actions, started, audits } = desk(t);
    const finishRetry = () =>
      t.sqlite.run("UPDATE runs SET finished_at = ? WHERE slot = ?", [t.now() + 1, SLOT]);
    expect((await actions.retrySlot(editor, SLOT)).kind).toBe("started");
    finishRetry();
    t.advance(5 * MINUTE);
    expect((await actions.retrySlot(editor, SLOT)).kind).toBe("started");
    finishRetry();
    t.advance(5 * MINUTE);
    // The first retry, at NOW, leaves the window an hour later.
    expect(await actions.retrySlot(editor, SLOT)).toEqual({ kind: "limited", until: NOW + HOUR });
    expect(started()).toBe(2);
    expect(audits()).toHaveLength(2);
    t.advance(HOUR - 10 * MINUTE + 1);
    expect((await actions.retrySlot(editor, SLOT)).kind).toBe("started");
  });

  test("the Scans tab shows how often a run was retried, by whom and when", async () => {
    const t = setup();
    addRun(t, SLOT, "done", NOW - MINUTE);
    t.sqlite.run(
      "UPDATE runs SET retries = 2, retried_at = ?, retried_by = ?, finished_at = ? WHERE slot = ?",
      [NOW, editor.id, NOW + 5, SLOT],
    );
    const [scan] = await desk(t).actions.scans();
    expect(scan).toMatchObject({
      retries: 2,
      retriedAt: NOW,
      retriedBy: editor.id,
      retrying: false,
    });
  });
});
