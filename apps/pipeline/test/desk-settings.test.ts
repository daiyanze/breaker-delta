/** The desk's Settings tab (#75): the view, a change, its audit row and its refusals. */
import { describe, expect, test } from "bun:test";
import { DeskSettingsSchema, SettingsSchema } from "@bd/contracts";
import { drizzleOver } from "@bd/db";
import type { DeskActions, DeskEditor } from "@bd/ports";
import { createPipeline, pipelineConfig } from "../src/core/app.ts";
import { createDeskActions } from "../src/core/desk.ts";
import type { Step } from "../src/core/runner.ts";
import { readSettings } from "../src/core/settings.ts";
import { memoryBlobs, migratedDatabase, NOW } from "./helpers.ts";

const DEFAULTS = SettingsSchema.parse({});
const editor: DeskEditor = { id: "a@example.org", method: "access" };
const HOUR = 60 * 60 * 1000;

/** A change made from the view as it is now, as the form does. */
async function change(desk: DeskActions, who: DeskEditor, patch: Record<string, unknown>) {
  const { version } = await desk.settings();
  return desk.changeSettings(who, patch, version);
}

function setup() {
  const { sqlite, db: port } = migratedDatabase();
  let now = NOW;
  const desk = createDeskActions(port, { now: () => now });
  const audit = () =>
    sqlite
      .query<{ editor: string; method: string; action: string; detail: string; at: number }, []>(
        "SELECT editor, method, action, detail, at FROM desk_audit ORDER BY id",
      )
      .all();
  const historyRows = () =>
    sqlite.query<{ n: number }, []>("SELECT COUNT(*) AS n FROM settings_history").get()?.n;
  return {
    sqlite,
    port,
    db: drizzleOver(port),
    desk,
    audit,
    historyRows,
    advance: (ms: number) => (now += ms),
  };
}

describe("settings view (#75)", () => {
  test("before anything is stored: the defaults, no time, no history, and nothing written", async () => {
    const { desk, historyRows } = setup();
    const view = await desk.settings();
    expect(DeskSettingsSchema.parse(view)).toEqual({
      current: DEFAULTS,
      updatedAt: null,
      history: [],
    });
    expect(historyRows()).toBe(0);
  });

  test("the history lists each change against the one before, newest first, not the seed", async () => {
    const { desk, db, advance } = setup();
    await readSettings(db, NOW);
    advance(HOUR);
    await change(desk, editor, { waveThreshold: 4, languages: ["en"] });
    advance(HOUR);
    await change(desk, editor, { waveThreshold: 5 });
    const view = DeskSettingsSchema.parse(await desk.settings());
    expect(view.updatedAt).toBe(new Date(NOW + 2 * HOUR).toISOString());
    expect(view.current).toEqual({ ...DEFAULTS, waveThreshold: 5, languages: ["en"] });
    expect(view.history).toEqual([
      {
        changedAt: new Date(NOW + 2 * HOUR).toISOString(),
        changes: [{ key: "waveThreshold", from: 4, to: 5 }],
      },
      {
        changedAt: new Date(NOW + HOUR).toISOString(),
        changes: [
          { key: "waveThreshold", from: 3, to: 4 },
          { key: "languages", from: ["en", "zh", "ja"], to: ["en"] },
        ],
      },
    ]);
  });

  test("a key the schema gained since a history row was written is not shown as a change", async () => {
    const { sqlite, desk } = setup();
    const { siteName: _, ...older } = DEFAULTS;
    sqlite.run("INSERT INTO settings_history (json, changed_at) VALUES (?, ?)", [
      JSON.stringify(older),
      NOW,
    ]);
    const later = { ...DEFAULTS, waveThreshold: 4 };
    sqlite.run("INSERT INTO settings_history (json, changed_at) VALUES (?, ?)", [
      JSON.stringify(later),
      NOW + HOUR,
    ]);
    sqlite.run("INSERT INTO settings (id, json, updated_at) VALUES (1, ?, ?)", [
      JSON.stringify(later),
      NOW + HOUR,
    ]);
    expect((await desk.settings()).history).toEqual([
      {
        changedAt: new Date(NOW + HOUR).toISOString(),
        changes: [{ key: "waveThreshold", from: 3, to: 4 }],
      },
    ]);
  });
});

describe("settings change (#75)", () => {
  test("a saved change names what it changed and writes its audit row with the keys only", async () => {
    const { desk, audit } = setup();
    const result = await change(desk, editor, { waveThreshold: 4, siteName: "Tide" });
    expect(result).toEqual({
      kind: "saved",
      changes: [
        { key: "waveThreshold", from: 3, to: 4 },
        { key: "siteName", from: "Breaker Delta", to: "Tide" },
      ],
    });
    expect(audit()).toEqual([
      {
        editor: "a@example.org",
        method: "access",
        action: "settings_changed",
        detail: JSON.stringify({ keys: ["waveThreshold", "siteName"] }),
        at: NOW,
      },
    ]);
  });

  test("a change to the values already there stores and audits nothing", async () => {
    const { desk, audit, historyRows } = setup();
    expect(await change(desk, editor, { waveThreshold: 3 })).toEqual({ kind: "unchanged" });
    expect(audit()).toEqual([]);
    expect(historyRows()).toBe(1);
  });

  const invalid: [string, Record<string, unknown>, Record<string, unknown>][] = [
    [
      "a number under its minimum",
      { waveThreshold: 1 },
      { key: "waveThreshold", code: "too_small", limit: 2 },
    ],
    [
      "a number over its maximum",
      { heightScale: 5000 },
      { key: "heightScale", code: "too_big", limit: 1000 },
    ],
    [
      "text for a number",
      { waveThreshold: "three" },
      { key: "waveThreshold", code: "invalid_type" },
    ],
    ["a blank site name", { siteName: "   " }, { key: "siteName", code: "too_small", limit: 1 }],
    ["an unknown key", { waveThresholds: 4 }, { key: "", code: "unknown_key" }],
  ];
  for (const [what, patch, issue] of invalid) {
    test(`refuses ${what}: says why, and stores and audits nothing`, async () => {
      const { desk, db, audit, historyRows } = setup();
      await readSettings(db, NOW);
      const before = await desk.settings();
      const result = await change(desk, editor, patch);
      expect(result.kind).toBe("invalid");
      if (result.kind !== "invalid") return;
      expect(result.issues).toContainEqual(expect.objectContaining(issue));
      expect(await desk.settings()).toEqual(before);
      expect(audit()).toEqual([]);
      expect(historyRows()).toBe(1);
    });
  }

  test("a change overtaken by another writer is a conflict, and neither stored nor audited", async () => {
    const { sqlite, port, audit } = setup();
    await readSettings(drizzleOver(port), NOW);
    const racing = createDeskActions(
      {
        ...port,
        async batch(statements) {
          sqlite.run("UPDATE settings SET json = ?, updated_at = ? WHERE id = 1", [
            JSON.stringify({ ...DEFAULTS, waveThreshold: 5 }),
            NOW + 1,
          ]);
          return port.batch(statements);
        },
      },
      { now: () => NOW + 2 },
    );
    expect(await change(racing, editor, { waveThreshold: 4 })).toEqual({ kind: "conflict" });
    expect(audit()).toEqual([]);
  });

  test("two editors: a change saved while the other has the form open is not reverted (409)", async () => {
    const { desk, audit, advance } = setup();
    const b: DeskEditor = { id: "b@example.org", method: "access" };
    // A and B both open the tab, on the defaults (nothing stored yet).
    const seenByA = await desk.settings();
    const seenByB = await desk.settings();
    expect(seenByA.version).toBe(seenByB.version);
    // B saves a new threshold.
    advance(HOUR);
    expect(
      await desk.changeSettings(b, { ...seenByB.current, waveThreshold: 5 }, seenByB.version),
    ).toEqual({ kind: "saved", changes: [{ key: "waveThreshold", from: 3, to: 5 }] });
    // A's form still holds the old threshold; A changes only the site name.
    advance(HOUR);
    expect(
      await desk.changeSettings(editor, { ...seenByA.current, siteName: "Tide" }, seenByA.version),
    ).toEqual({ kind: "conflict" });
    const now = await desk.settings();
    expect(now.current).toEqual({ ...DEFAULTS, waveThreshold: 5 });
    expect(now.history.map((h) => h.changes)).toEqual([[{ key: "waveThreshold", from: 3, to: 5 }]]);
    expect(audit().map((r) => r.editor)).toEqual(["b@example.org"]);
    // From the view as it is now, A's change goes through and keeps B's.
    expect(
      await desk.changeSettings(editor, { ...now.current, siteName: "Tide" }, now.version),
    ).toEqual({ kind: "saved", changes: [{ key: "siteName", from: "Breaker Delta", to: "Tide" }] });
    expect((await desk.settings()).current).toEqual({
      ...DEFAULTS,
      waveThreshold: 5,
      siteName: "Tide",
    });
  });

  test("a change naming no version, or a made-up one, is a conflict", async () => {
    const { desk, historyRows } = setup();
    for (const version of ["", "0".repeat(64)]) {
      expect(await desk.changeSettings(editor, { waveThreshold: 4 }, version)).toEqual({
        kind: "conflict",
      });
    }
    expect((await desk.settings()).current.waveThreshold).toBe(3);
    expect(historyRows()).toBe(1);
  });

  test("a saved change takes effect from the next run, not the run in progress", async () => {
    const { port, desk, advance } = setup();
    const seen: number[] = [];
    let changeDuringRun = false;
    const step: Step = {
      name: "reads",
      run: async (ctx) => {
        seen.push((await readSettings(ctx.db, ctx.now())).settings.waveThreshold);
        return null;
      },
    };
    const late: Step = {
      name: "late",
      run: async () => {
        if (changeDuringRun) await change(desk, editor, { waveThreshold: 6 });
        return null;
      },
    };
    let now = NOW;
    const pipeline = createPipeline(
      { db: port, clock: { now: () => now }, blobs: memoryBlobs().blobs },
      pipelineConfig({}),
      [step, late],
    );
    changeDuringRun = true;
    await pipeline.tick();
    changeDuringRun = false;
    now += HOUR;
    advance(HOUR);
    await pipeline.tick();
    expect(seen).toEqual([3, 6]);
  });
});
