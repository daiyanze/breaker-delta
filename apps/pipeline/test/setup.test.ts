import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DeskEditor } from "@bd/ports";
import { createDeskActions } from "../src/core/desk.ts";
import { type SetupPorts, STARTER_GROUPS } from "../src/core/setup.ts";
import { localKeys } from "../src/local/keys.ts";
import { migratedDatabase, NOW } from "./helpers.ts";

const ED: DeskEditor = { id: "this-machine", method: "local" };
const KEY = "made-up-key-for-a-test";

function answering(status: number) {
  const calls: { url: string; auth: string | null }[] = [];
  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(input),
      auth: new Headers(init?.headers).get("authorization"),
    });
    if (status !== 200) return new Response("no", { status });
    return Response.json({ choices: [{ message: { content: '{"ok":true}' } }] });
  }) as typeof fetch;
  return { f, calls };
}

function setup(over: Partial<SetupPorts> = {}, status = 200) {
  const { sqlite, db } = migratedDatabase();
  const put: [string, string][] = [];
  const model = answering(status);
  let runs = 0;
  const desk = createDeskActions(db, { now: () => NOW }, undefined, {
    keys: { kind: "file", put: async (ref, key) => void put.push([ref, key]) },
    secret: () => undefined,
    modelFetch: model.f,
    startRun: () => void runs++,
    localModel: null,
    ...over,
  });
  const q = <T>(s: string) => sqlite.query(s).all() as T[];
  return { desk, sqlite, put, model, q, runs: () => runs };
}

describe("first-run setup (#153)", () => {
  test("a fresh install starts with nothing done and the launch list's groups", async () => {
    const { desk } = setup();
    const s = await desk.setup();
    expect(s).toMatchObject({
      finished: false,
      summaries: null,
      sources: false,
      firstScan: "none",
      keys: "file",
    });
    expect(s.presets.map((p) => p.id)).toEqual(["anthropic", "openai"]);
    expect(s.groups.length).toBe(20);
    expect(s.groups.filter((g) => g.enabled).map((g) => g.id)).toEqual([...STARTER_GROUPS]);
  });

  test("a key that works is kept in the key store, never in settings, and the preset becomes every chain", async () => {
    const { desk, put, model, q } = setup();
    const result = await desk.setupSummaries(ED, { preset: "anthropic", key: KEY });
    expect(result.kind).toBe("ok");
    expect(model.calls).toHaveLength(1);
    expect(model.calls[0]?.auth).toBe(`Bearer ${KEY}`);
    expect(put).toEqual([["SUMMARY_KEY_ANTHROPIC", KEY]]);
    const [row] = q<{ json: string }>("SELECT json FROM settings");
    expect(row?.json).not.toContain(KEY);
    const stored = JSON.parse(row?.json ?? "{}");
    for (const chain of ["assignProviders", "summarizeProviders", "reviewProviders"]) {
      expect(stored[chain]).toEqual([
        expect.objectContaining({ name: "Anthropic", apiKeyRef: "SUMMARY_KEY_ANTHROPIC" }),
      ]);
    }
    const audit = q<{ action: string; detail: string }>("SELECT action, detail FROM desk_audit");
    expect(audit.map((a) => a.action)).toEqual([
      "setup_key_test",
      "settings_changed",
      "setup_summaries",
    ]);
    expect(JSON.stringify(audit)).not.toContain(KEY);
    expect((await desk.setup()).summaries).toEqual({ choice: "anthropic" });
  });

  test.each([
    [401, "wrong_key"],
    [402, "no_credit"],
    [429, "no_credit"],
    [503, "no_answer"],
  ] as const)(
    "a key refused with %d stays on the step and says %s, keeping nothing",
    async (status, reason) => {
      const { desk, put, q } = setup({}, status);
      expect(await desk.setupSummaries(ED, { preset: "openai", key: KEY })).toEqual({
        kind: "failed",
        reason,
      });
      expect(put).toEqual([]);
      expect(q("SELECT * FROM setup_steps")).toEqual([]);
      expect((await desk.setup()).summaries).toBeNull();
    },
  );

  test("on Cloudflare the key is the secret already set, and a missing one says so", async () => {
    const secrets: Record<string, string> = {};
    const { desk, put, model } = setup({
      keys: { kind: "secret", put: async () => {} },
      secret: (n) => secrets[n],
    });
    expect(await desk.setupSummaries(ED, { preset: "openai", key: "ignored" })).toEqual({
      kind: "failed",
      reason: "no_key",
    });
    expect(model.calls).toHaveLength(0);
    secrets.SUMMARY_KEY_OPENAI = KEY;
    expect((await desk.setupSummaries(ED, { preset: "openai" })).kind).toBe("ok");
    expect(model.calls[0]?.auth).toBe(`Bearer ${KEY}`);
    expect(put).toEqual([]);
  });

  test("summaries can be skipped: every chain is emptied, titles only", async () => {
    const { desk, q, model } = setup();
    expect(await desk.setupSummaries(ED, { preset: "none" })).toEqual({ kind: "skipped" });
    expect(model.calls).toHaveLength(0);
    expect(q("SELECT step, choice FROM setup_steps")).toEqual([
      { step: "summaries", choice: "none" },
    ]);
  });

  test("the local model is offered when the bridge runs, and needs no key", async () => {
    const { desk, model } = setup({
      localModel: { baseUrl: "http://127.0.0.1:8789/v1", model: "local-agent" },
    });
    const preset = (await desk.setup()).presets.at(-1);
    expect(preset).toEqual({ id: "local", name: null, keyRef: null });
    expect((await desk.setupSummaries(ED, { preset: "local" })).kind).toBe("ok");
    expect(model.calls[0]).toEqual({
      url: "http://127.0.0.1:8789/v1/chat/completions",
      auth: null,
    });
  });

  test("confirming the sources lists the groups and switches off the ones left out", async () => {
    const { desk, q } = setup();
    await desk.setupSources(ED, ["hackernews", "github"]);
    const on = q<{ id: string }>("SELECT id FROM source_groups WHERE enabled = 1 ORDER BY id");
    expect(on.map((r) => r.id)).toEqual(["github", "hackernews"]);
    expect(q<{ n: number }>("SELECT COUNT(*) AS n FROM source_groups")[0]?.n).toBe(20);
    expect((await desk.setup()).sources).toBe(true);
  });

  test("the scan starts once; setup is finished when both steps are settled and a run is done", async () => {
    const { desk, sqlite, runs } = setup();
    expect(await desk.startScan(ED)).toEqual({ kind: "started" });
    expect(runs()).toBe(1);
    sqlite
      .query("INSERT INTO runs (slot, status, started_at) VALUES ('s1', 'running', ?)")
      .run(NOW);
    expect(await desk.startScan(ED)).toEqual({ kind: "running" });
    expect(runs()).toBe(1);
    expect((await desk.setup()).firstScan).toBe("running");
    sqlite.query("UPDATE runs SET status = 'done', finished_at = ? WHERE slot = 's1'").run(NOW);
    expect((await desk.setup()).finished).toBe(false);
    await desk.setupSummaries(ED, { preset: "none" });
    await desk.setupSources(ED, ["hackernews"]);
    expect((await desk.setup()).finished).toBe(true);
  });

  test("an instance that had run before setup existed is finished by the migration", () => {
    const { sqlite } = migratedDatabase();
    sqlite.exec("DELETE FROM setup_steps");
    sqlite
      .query("INSERT INTO runs (slot, status, started_at, finished_at) VALUES ('s1', 'done', 1, 2)")
      .run();
    sqlite.exec(
      readFileSync(
        join(import.meta.dir, "../../../packages/db/migrations/0009_setup_steps.sql"),
        "utf8",
      ),
    );
    expect(sqlite.query("SELECT step, editor, at FROM setup_steps").all()).toEqual([
      { step: "finished", editor: "migration", at: 2 },
    ]);
  });
});

describe("local key file (#153)", () => {
  test("a saved key is read back after the environment, owner-only, one line per key", async () => {
    const dir = mkdtempSync(join(tmpdir(), "bd-keys-"));
    try {
      const keys = localKeys(dir, { SUMMARY_KEY_OPENAI: "from-env" });
      await keys.store.put("SUMMARY_KEY_ANTHROPIC", KEY);
      await keys.store.put("SUMMARY_KEY_OPENAI", "from-file");
      expect(keys.read("SUMMARY_KEY_ANTHROPIC")).toBe(KEY);
      expect(keys.read("SUMMARY_KEY_OPENAI")).toBe("from-env");
      expect(keys.read("NOTHING")).toBeUndefined();
      const file = join(dir, "keys.env");
      if (process.platform !== "win32") expect(statSync(file).mode & 0o777).toBe(0o600);
      expect(readFileSync(file, "utf8")).toBe(
        `SUMMARY_KEY_ANTHROPIC=${KEY}\nSUMMARY_KEY_OPENAI=from-file\n`,
      );
      await expect(keys.store.put("bad name", "x")).rejects.toThrow();
      await expect(keys.store.put("SUMMARY_KEY_X", "a\nb")).rejects.toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("a new install waits for setup (#153)", () => {
  test("held until setup asks for the first scan, then runs; an install that ran is never held", async () => {
    const { createPipeline } = await import("../src/core/app.ts");
    const { db, sqlite } = migratedDatabase();
    const ran: string[] = [];
    const steps = [{ name: "sources", run: async () => void ran.push("sources") }];
    const pipeline = createPipeline(
      { db, clock: { now: () => NOW }, blobs: undefined as never },
      { probeToken: null, reportToken: null, model: null, awaitSetup: true },
      steps as never,
    );
    expect(await pipeline.tick()).toMatchObject({
      started: false,
      reason: "waiting for first-run setup",
    });
    expect(ran).toEqual([]);
    const desk = createDeskActions(db, { now: () => NOW });
    await desk.startScan(ED);
    expect((await pipeline.tick()).started).toBe(true);
    expect(ran).toEqual(["sources"]);
    sqlite.exec("DELETE FROM setup_steps");
    // A run exists now: never held again.
    const { setupGate } = await import("../src/core/setup.ts");
    expect(await setupGate(db)).toEqual({ hold: false, titlesOnly: false });
  });

  test("summaries set to none make runs titles only", async () => {
    const { setupGate } = await import("../src/core/setup.ts");
    const { desk, sqlite } = setup();
    await desk.setupSummaries(ED, { preset: "none" });
    const db = (await import("@bd/db/bun")).sqliteDatabase(sqlite);
    expect((await setupGate(db)).titlesOnly).toBe(true);
  });
});

describe("review fixes (#153)", () => {
  test("a provider added in Settings after none turns summaries back on", async () => {
    const { setupGate } = await import("../src/core/setup.ts");
    const { desk, sqlite } = setup();
    await desk.setupSummaries(ED, { preset: "none" });
    const db = (await import("@bd/db/bun")).sqliteDatabase(sqlite);
    const { current, version } = await desk.settings();
    expect(current.summarizeProviders).toEqual([]);
    const provider = { name: "One", baseUrl: "http://x/v1/", apiKeyRef: "K", model: "m" };
    const saved = await desk.changeSettings(ED, { summarizeProviders: [provider] }, version);
    expect(saved.kind).toBe("saved");
    const after = await desk.settings();
    expect(
      (await setupGate(db, (after.current.summarizeProviders as unknown[]).length)).titlesOnly,
    ).toBe(false);
  });

  test("a 404 (no such address or model) is not called a wrong key", async () => {
    const { desk } = setup({}, 404);
    expect(await desk.setupSummaries(ED, { preset: "openai", key: KEY })).toEqual({
      kind: "failed",
      reason: "no_answer",
    });
  });
});
