/**
 * Retrying a slot from the desk (#453): the runner's reopen, the scan of the
 * groups a slot missed, the whole retry, and the desk's guards. In-memory
 * SQLite, memory blobs and a fake fetch; no fetched text.
 */
import { describe, expect, test } from "bun:test";
import { drizzleOver, runSteps, runs } from "@bd/db";
import type { DeskEditor } from "@bd/ports";
import { eq } from "drizzle-orm";
import { createDeskActions } from "../src/core/desk.ts";
import { retrySlot } from "../src/core/retry.ts";
import { reopenSlot, runSlot, type Step } from "../src/core/runner.ts";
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

describe("reopenSlot (#453)", () => {
  test("opens a finished run again, counts the retry and forgets every step but those kept", async () => {
    const t = setup();
    const seen: ScanOutput[] = [];
    await changeSettings(t.orm, NOW, settings);
    expect(await firstRun(t, seen)).toEqual({ status: "done", resumed: false });
    expect(t.stepNames()).toEqual(["ingest:done", "scan:done"]);

    t.advance(10 * MINUTE);
    const opened = await reopenSlot(t.orm, SLOT, t.now(), OPTIONS.leaseMs, {
      by: editor.id,
      keep: ["sources", "scan"],
    });
    expect(opened).toBe(true);
    expect(t.run()).toMatchObject({
      status: "running",
      finished_at: null,
      lease_until: t.now() + OPTIONS.leaseMs,
      retries: 1,
      retried_at: t.now(),
      retried_by: editor.id,
    });
    expect(t.stepNames()).toEqual(["scan:done"]);
  });

  test("refuses a slot with no run, and one whose lease a runner holds", async () => {
    const t = setup();
    const keep = { by: editor.id, keep: ["scan"] };
    expect(await reopenSlot(t.orm, SLOT, NOW, OPTIONS.leaseMs, keep)).toBe(false);
    await t.orm
      .insert(runs)
      .values({ slot: SLOT, status: "running", startedAt: NOW, leaseUntil: NOW + MINUTE });
    expect(await reopenSlot(t.orm, SLOT, NOW, OPTIONS.leaseMs, keep)).toBe(false);
    expect(t.run()).toMatchObject({ retries: 0, retried_by: null });
    // A lapsed lease (its runner stopped) can be taken.
    expect(await reopenSlot(t.orm, SLOT, NOW + 2 * MINUTE, OPTIONS.leaseMs, keep)).toBe(true);
  });
});

describe("retrySlot (#453)", () => {
  test("fetches only the groups the slot missed, adds them to the scan, then runs the rest again", async () => {
    const t = setup();
    const seen: ScanOutput[] = [];
    await changeSettings(t.orm, NOW, settings);
    await firstRun(t, seen);
    expect(seen[0]).toMatchObject({ fetched: ["a", "c"], missing: ["b"] });
    expect(t.scanRows().map((r) => [r.group_id, r.ok, r.error !== null])).toEqual([
      ["a", 1, false],
      ["b", 0, true],
      ["c", 1, true],
    ]);

    t.advance(10 * MINUTE);
    const { f, calls } = fakeFetch({ "https://b.test/feed": [json({ items: [5, 6] })] });
    const scan = { blobs: t.blobs, fetch: f, groups: GROUPS, adapters: ADAPTERS };
    const steps = [scanStep(scan), laterStep("ingest", seen)];
    const result = await retrySlot(t.orm, t.now, SLOT, editor.id, scan, steps, OPTIONS);

    expect(result).toEqual({ status: "done", tried: ["b"], recovered: ["b"] });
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
    expect(t.run()).toMatchObject({
      status: "done",
      lease_until: null,
      retries: 1,
      retried_by: editor.id,
    });
    const scanRow = await t.orm.select().from(runSteps).where(eq(runSteps.step, "scan")).get();
    expect(JSON.parse(scanRow?.output ?? "{}")).toMatchObject({ fetched: ["a", "c", "b"] });
  });

  test("a group still missing keeps its row with the latest error, and the run goes on", async () => {
    const t = setup();
    const seen: ScanOutput[] = [];
    await changeSettings(t.orm, NOW, settings);
    await firstRun(t, seen);
    const { f } = fakeFetch({ "https://b.test/feed": [json({}, 503)] });
    const scan = { blobs: t.blobs, fetch: f, groups: GROUPS, adapters: ADAPTERS };
    const steps = [scanStep(scan), laterStep("ingest", seen)];
    const result = await retrySlot(t.orm, t.now, SLOT, editor.id, scan, steps, OPTIONS);
    expect(result).toEqual({ status: "done", tried: ["b"], recovered: [] });
    expect(seen[1]).toMatchObject({ fetched: ["a", "c"], missing: ["b"] });
    expect(t.scanRows().map((r) => [r.group_id, r.ok, r.error])).toEqual([
      ["a", 1, null],
      ["b", 0, "HTTP 503"],
      ["c", 1, "1 of 2 URLs failed; first: HTTP 404"],
    ]);
    expect(t.store.has(rawKey(SLOT, "b"))).toBe(false);
  });

  test("a slot whose groups all answered fetches nothing and runs its failed steps again", async () => {
    const t = setup();
    const seen: ScanOutput[] = [];
    await changeSettings(t.orm, NOW, settings);
    const { f } = fakeFetch({ "https://a.test/feed": [json({ items: [1] })] });
    const one = { blobs: t.blobs, fetch: f, groups: [group("a")], adapters: ADAPTERS };
    const first = await runSlot(
      t.orm,
      t.now,
      SLOT,
      [scanStep(one), laterStep("ingest", seen, true)],
      OPTIONS,
    );
    expect(first.status).toBe("failed");

    const { f: none, calls } = fakeFetch({});
    const again = { ...one, fetch: none };
    const steps = [scanStep(again), laterStep("ingest", seen)];
    const result = await retrySlot(t.orm, t.now, SLOT, editor.id, again, steps, OPTIONS);
    expect(result).toEqual({ status: "done", tried: [], recovered: [] });
    expect(calls).toEqual([]);
    expect(t.stepNames()).toEqual(["ingest:done", "scan:done"]);
  });

  test("a retry never runs alongside a runner that holds the slot", async () => {
    const t = setup();
    await t.orm
      .insert(runs)
      .values({ slot: SLOT, status: "running", startedAt: NOW, leaseUntil: NOW + MINUTE });
    const { f, calls } = fakeFetch({});
    const scan = { blobs: t.blobs, fetch: f, groups: GROUPS, adapters: ADAPTERS };
    let ran = 0;
    const steps: Step[] = [{ name: "ingest", run: async () => ran++ }];
    expect(await retrySlot(t.orm, t.now, SLOT, editor.id, scan, steps, OPTIONS)).toEqual({
      status: "refused",
    });
    expect(ran).toBe(0);
    expect(calls).toEqual([]);
  });
});

describe("the desk's Retry this slot (#453)", () => {
  function desk(t: T) {
    const started: [string, string][] = [];
    const actions = createDeskActions(t.db, { now: t.now }, undefined, undefined, {
      retry: (slot, by) => started.push([slot, by]),
    });
    const audits = () =>
      t.sqlite
        .query(
          "SELECT editor, method, action, detail, at FROM desk_audit WHERE action = 'retry_slot'",
        )
        .all() as { editor: string; method: string; detail: string; at: number }[];
    return { actions, started, audits };
  }

  const addRun = (
    t: T,
    slot: string,
    status: string,
    startedAt: number,
    lease: number | null = null,
  ) =>
    t.sqlite.run("INSERT INTO runs (slot, status, started_at, lease_until) VALUES (?, ?, ?, ?)", [
      slot,
      status,
      startedAt,
      lease,
    ]);
  const addScan = (t: T, slot: string, groupId: string, ok: boolean, error: string | null = null) =>
    t.sqlite.run(
      "INSERT INTO scan_results (slot, group_id, ok, item_count, error) VALUES (?, ?, ?, 0, ?)",
      [slot, groupId, ok ? 1 : 0, error],
    );

  test("starts the latest slot's retry, audited with the editor and the groups that did not answer", async () => {
    const t = setup();
    addRun(t, "20261119T0400", "done", NOW - HOUR);
    addRun(t, SLOT, "done", NOW - MINUTE);
    addScan(t, SLOT, "a", true);
    addScan(t, SLOT, "b", false, "HTTP 500");
    addScan(t, SLOT, "c", true, "1 of 2 URLs failed; first: HTTP 404");
    const { actions, started, audits } = desk(t);
    // c answered in part: it counts as fetched, as the Scans tab shows it.
    expect(await actions.retrySlot(editor, SLOT)).toEqual({ kind: "started", groups: 1 });
    expect(started).toEqual([[SLOT, editor.id]]);
    expect(audits()).toEqual([
      {
        editor: editor.id,
        method: "access",
        action: "retry_slot",
        detail: JSON.stringify({ slot: SLOT, groups: 1 }),
        at: NOW,
      } as never,
    ]);
    // The Scans tab offers it on the latest run only.
    const scans = await actions.scans();
    expect(scans.map((s) => [s.slot, s.retryable])).toEqual([
      [SLOT, true],
      ["20261119T0400", false],
    ]);
  });

  test("an older slot, a slot a runner holds, and a done slot with nothing failed start nothing", async () => {
    const t = setup();
    addRun(t, "20261119T0400", "failed", NOW - HOUR);
    addRun(t, SLOT, "done", NOW - MINUTE);
    addScan(t, SLOT, "a", true);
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
    expect(started).toEqual([]);
    expect(audits()).toEqual([]);
  });

  test("a failed run with no failed group is retried, fetching nothing", async () => {
    const t = setup();
    addRun(t, SLOT, "failed", NOW - MINUTE);
    addScan(t, SLOT, "a", true);
    const { actions, started } = desk(t);
    expect(await actions.retrySlot(editor, SLOT)).toEqual({ kind: "started", groups: 0 });
    expect(started).toHaveLength(1);
  });

  test("at most deskSlotRetriesPerHour retries start in any hour", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW, { deskSlotRetriesPerHour: 2 });
    addRun(t, SLOT, "failed", NOW - MINUTE);
    const { actions, started, audits } = desk(t);
    expect((await actions.retrySlot(editor, SLOT)).kind).toBe("started");
    t.advance(5 * MINUTE);
    expect((await actions.retrySlot(editor, SLOT)).kind).toBe("started");
    t.advance(5 * MINUTE);
    // The first retry, at NOW, leaves the window an hour later.
    expect(await actions.retrySlot(editor, SLOT)).toEqual({ kind: "limited", until: NOW + HOUR });
    expect(started).toHaveLength(2);
    expect(audits()).toHaveLength(2);
    t.advance(HOUR - 10 * MINUTE + 1);
    expect((await actions.retrySlot(editor, SLOT)).kind).toBe("started");
  });

  test("the Scans tab shows how often a run was retried, by whom and when", async () => {
    const t = setup();
    addRun(t, SLOT, "done", NOW - MINUTE);
    t.sqlite.run("UPDATE runs SET retries = 2, retried_at = ?, retried_by = ? WHERE slot = ?", [
      NOW,
      editor.id,
      SLOT,
    ]);
    const [scan] = await desk(t).actions.scans();
    expect(scan).toMatchObject({ retries: 2, retriedAt: NOW, retriedBy: editor.id });
  });
});
