import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_ASSIGN_PROVIDERS, DEFAULT_SUMMARIZE_PROVIDERS, QUEUE_URL } from "@bd/contracts";
import type { DeskEditor } from "@bd/ports";
import { createDeskActions } from "../src/core/desk.ts";
import { isProjectName, type SetupPorts, STARTER_GROUPS } from "../src/core/setup.ts";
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
    // #451 put the default chains' preset first; the others are unchanged.
    expect(s.presets.map((p) => p.id)).toEqual(["recommended", "anthropic", "openai"]);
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

describe("the site's name in setup (#624)", () => {
  test("a fresh install is not named yet: the setting is still the project's name", async () => {
    const { desk } = setup();
    expect((await desk.setup()).name).toBeNull();
  });

  test("a name of its own becomes the siteName setting, trimmed, audited, and settles the step", async () => {
    const { desk, q } = setup();
    expect(await desk.setupName(ED, "  The Harbour Post ")).toEqual({ kind: "ok" });
    expect((await desk.setup()).name).toBe("The Harbour Post");
    const [row] = q<{ json: string }>("SELECT json FROM settings");
    expect(JSON.parse(row?.json ?? "{}").siteName).toBe("The Harbour Post");
    const audit = q<{ detail: string }>(
      "SELECT detail FROM desk_audit WHERE action = 'setup_name'",
    );
    expect(audit.map((a) => JSON.parse(a.detail))).toEqual([{ siteName: "The Harbour Post" }]);
  });

  test("the project's name is refused however it is written, and nothing is kept", async () => {
    const { desk, q } = setup();
    for (const name of [
      "Breaker Delta",
      "breakerdelta",
      " BREAKER-DELTA ",
      "Breaker_Delta",
      "Ｂｒｅａｋｅｒ Ｄｅｌｔａ",
      "浪尖",
      " 浪 尖 ",
      "波頭",
    ]) {
      expect(await desk.setupName(ED, name)).toEqual({ kind: "refused", reason: "reserved" });
    }
    expect((await desk.setup()).name).toBeNull();
    expect(q("SELECT 1 FROM desk_audit WHERE action = 'setup_name'")).toEqual([]);
  });

  test("only the exact name is the project's: a name that contains it is the site's own", () => {
    expect(isProjectName("Breaker Delta")).toBe(true);
    expect(isProjectName("Breaker Delta Daily")).toBe(false);
    expect(isProjectName("Delta Breaker")).toBe(false);
    expect(isProjectName("浪尖")).toBe(true);
    expect(isProjectName("波頭")).toBe(true);
    expect(isProjectName("浪尖日报")).toBe(false);
    expect(isProjectName("波頭ニュース")).toBe(false);
  });

  test("a blank name and one over the setting's length are refused", async () => {
    const { desk } = setup();
    expect(await desk.setupName(ED, "   ")).toEqual({ kind: "refused", reason: "empty" });
    expect(await desk.setupName(ED, "x".repeat(61))).toEqual({ kind: "refused", reason: "long" });
    expect(await desk.setupName(ED, "x".repeat(60))).toEqual({ kind: "ok" });
  });

  test("an instance that finished setup before the step existed stays finished under the project's name", async () => {
    const { desk, sqlite } = setup();
    await desk.setupSummaries(ED, { preset: "none" });
    await desk.setupSources(ED, [...STARTER_GROUPS]);
    sqlite.run("INSERT INTO runs (slot, status, started_at) VALUES ('2026-12-13T00', 'done', 1)");
    const s = await desk.setup();
    expect(s.finished).toBe(true);
    expect(s.name).toBeNull();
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

describe("the default model chains from the desk (#451)", () => {
  /** Answers every call, except a 401 from any host in `refuse`. */
  function byHost(refuse: string[] = []) {
    const hosts: string[] = [];
    const f = (async (input: string | URL | Request) => {
      const host = new URL(String(input)).hostname;
      hosts.push(host);
      if (refuse.includes(host)) return new Response("no", { status: 401 });
      return Response.json({ choices: [{ message: { content: '{"ok":true}' } }] });
    }) as typeof fetch;
    return { f, hosts };
  }
  const SECRETS: Record<string, string> = { GROQ_API_KEY: KEY, GEMINI_API_KEY: KEY };
  const empty = async (desk: ReturnType<typeof setup>["desk"]) => {
    const { version } = await desk.settings();
    await desk.changeSettings(ED, { assignProviders: [], summarizeProviders: [] }, version);
  };

  test("the recommended preset lists every key its chains name and is first", async () => {
    const { desk } = setup();
    const [first] = (await desk.setup()).presets;
    const refs = [...DEFAULT_ASSIGN_PROVIDERS, ...DEFAULT_SUMMARIZE_PROVIDERS].flatMap((p) =>
      p.apiKeyRef ? [p.apiKeyRef] : [],
    );
    expect(first).toEqual({
      id: "recommended",
      name: null,
      keyRef: null,
      keyRefs: [...new Set(refs)],
    });
    expect(first?.keyRefs).toContain("GROQ_API_KEY");
    expect(first?.keyRefs).toContain("GEMINI_API_KEY");
  });

  test("it tests each provider whose key is set and writes a different chain per task", async () => {
    const model = byHost();
    const { desk, q } = setup({ secret: (n) => SECRETS[n], modelFetch: model.f });
    await empty(desk);
    const result = await desk.setupSummaries(ED, { preset: "recommended", key: "ignored" });
    expect(result.kind).toBe("ok");
    // Groq and Gemini once each; DeepSeek has no key, Workers AI no binding.
    expect([...model.hosts].sort()).toEqual(["api.groq.com", "generativelanguage.googleapis.com"]);
    const { current } = await desk.settings();
    expect(current.assignProviders).toEqual([...DEFAULT_ASSIGN_PROVIDERS]);
    expect(current.summarizeProviders).toEqual([...DEFAULT_SUMMARIZE_PROVIDERS]);
    expect(current.assignProviders).not.toEqual(current.summarizeProviders);
    expect(current.reviewProviders).toEqual([]);
    expect(
      q<{ action: string }>("SELECT action FROM desk_audit ORDER BY id").map((a) => a.action),
    ).toEqual(["settings_changed", "setup_key_test", "settings_changed", "setup_summaries"]);
    expect((await desk.setup()).summaries).toEqual({ choice: "recommended" });
  });

  test("with no key set it says so and keeps nothing", async () => {
    const model = byHost();
    const { desk, q } = setup({ modelFetch: model.f });
    expect(await desk.setupSummaries(ED, { preset: "recommended" })).toEqual({
      kind: "failed",
      reason: "no_key",
    });
    expect(model.hosts).toEqual([]);
    expect(q("SELECT * FROM setup_steps")).toEqual([]);
  });

  test("a refused key fails the step, and the chains stay as they were", async () => {
    const model = byHost(["generativelanguage.googleapis.com"]);
    const { desk, q } = setup({ secret: (n) => SECRETS[n], modelFetch: model.f });
    await empty(desk);
    expect(await desk.setupSummaries(ED, { preset: "recommended" })).toEqual({
      kind: "failed",
      reason: "wrong_key",
    });
    const { current } = await desk.settings();
    expect(current.assignProviders).toEqual([]);
    expect(current.summarizeProviders).toEqual([]);
    expect(q("SELECT * FROM setup_steps")).toEqual([]);
  });

  test("on stored empty chains, one action sets both to the defaults, recorded in history and audit", async () => {
    const { desk, q } = setup();
    await empty(desk);
    const before = q<{ n: number }>("SELECT COUNT(*) AS n FROM settings_history")[0]?.n ?? 0;
    const { version } = await desk.settings();
    const result = await desk.useDefaultChains(ED, version);
    expect(result.kind).toBe("saved");
    const { current } = await desk.settings();
    expect(current.assignProviders).toEqual([...DEFAULT_ASSIGN_PROVIDERS]);
    expect(current.summarizeProviders).toEqual([...DEFAULT_SUMMARIZE_PROVIDERS]);
    expect(q<{ n: number }>("SELECT COUNT(*) AS n FROM settings_history")[0]?.n).toBe(before + 1);
    const [last] = q<{ action: string; detail: string }>(
      "SELECT action, detail FROM desk_audit ORDER BY id DESC LIMIT 1",
    );
    expect(last?.action).toBe("settings_changed");
    expect(last?.detail).toContain("assignProviders");
    expect(last?.detail).toContain("summarizeProviders");
    // From a version that moved on, nothing is stored.
    expect(await desk.useDefaultChains(ED, version)).toEqual({ kind: "conflict" });
  });

  test("the summarize job queue stays first when the defaults are set", async () => {
    const { desk } = setup();
    const queue = { name: "queue", baseUrl: QUEUE_URL, model: "agent" };
    const { version } = await desk.settings();
    await desk.changeSettings(ED, { summarizeProviders: [queue] }, version);
    await desk.useDefaultChains(ED, (await desk.settings()).version);
    const { current } = await desk.settings();
    expect(current.summarizeProviders).toEqual([queue, ...DEFAULT_SUMMARIZE_PROVIDERS]);
  });

  test("an empty or keyless chain shows as calling no model; a set key or the queue counts", async () => {
    const secrets: Record<string, string> = {};
    const { desk } = setup({ secret: (n) => secrets[n] });
    const chains = async () => (await desk.setup()).chains;
    expect(await chains()).toEqual([
      { task: "assign", providers: DEFAULT_ASSIGN_PROVIDERS.length, usable: 0 },
      { task: "summarize", providers: DEFAULT_SUMMARIZE_PROVIDERS.length, usable: 0 },
    ]);
    secrets.GEMINI_API_KEY = KEY;
    expect((await chains())[1]?.usable).toBe(1);
    await empty(desk);
    expect(await chains()).toEqual([
      { task: "assign", providers: 0, usable: 0 },
      { task: "summarize", providers: 0, usable: 0 },
    ]);
    const queue = { name: "queue", baseUrl: QUEUE_URL, model: "agent" };
    await desk.changeSettings(ED, { summarizeProviders: [queue] }, (await desk.settings()).version);
    expect((await chains())[1]).toEqual({ task: "summarize", providers: 1, usable: 1 });
  });

  test("Workers AI counts where the adapter has the binding", async () => {
    const { desk } = setup({ workersAi: true });
    expect((await desk.setup()).chains[0]?.usable).toBe(1);
  });

  test("a summarize chain that can call a model settles the step, so setup offers no preset over it", async () => {
    const secrets: Record<string, string> = {};
    const { desk, q } = setup({ secret: (n) => secrets[n] });
    expect((await desk.setup()).summaries).toBeNull();
    secrets.GROQ_API_KEY = KEY;
    expect((await desk.setup()).summaries).toEqual({ choice: "settings" });
    expect(q("SELECT * FROM setup_steps")).toEqual([]);
    // A choice made in setup still wins.
    await desk.setupSummaries(ED, { preset: "none" });
    expect((await desk.setup()).summaries).toEqual({ choice: "none" });
  });
});
