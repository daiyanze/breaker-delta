/**
 * Provider chains from settings (#42): keys are read through the adapter's
 * secret reader and reach only the request's authorization header; assign
 * and summarize use their own chains; a task with an empty chain, or any
 * task while no prompts are given, is skipped and the board still updates.
 *
 * These tests inject `PROMPTS`: the input as JSON, which the stand-in
 * endpoint reads back. It is not a real prompt; `assign-v1` and
 * `summarize-v3` are tested in `packages/judge/src/`. One test runs assign
 * with the shipped prompts as `pipelineConfig` gives them.
 *
 * The runs use the recorded fixture sources and a stand-in model endpoint
 * that answers with the fake driver's output. Assertions compare ids,
 * counts and hosts only, never fetched text (invariant 6).
 */
import { describe, expect, spyOn, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Provider } from "@bd/contracts";
import { drizzleOver } from "@bd/db";
import {
  type AssignInput,
  type DriverPrompts,
  fakeAssign,
  fakeSummarize,
  PROMPTS as SHIPPED,
  type SummarizeInput,
} from "@bd/judge";
import { createPipeline, pipelineConfig } from "../src/core/app.ts";
import type { AssignOutput } from "../src/core/assign.ts";
import type { ComputeOutput } from "../src/core/compute.ts";
import type { EnrichOutput } from "../src/core/enrich.ts";
import { fixtureFetch } from "../src/core/fixture-sources.ts";
import {
  parseProviderKeyHosts,
  resolveProviders,
  runModel,
  stringVars,
} from "../src/core/model.ts";
import { changeSettings } from "../src/core/settings.ts";
import { STEP_NAMES } from "../src/core/steps.ts";
import type { SummarizeOutput } from "../src/core/summarize.ts";
import { memoryBlobs, migratedDatabase, NOW, SLOT } from "./helpers.ts";

const HOUR = 3_600_000;
const SLOT_2 = "20261119T0600";
const FIXTURES = join(import.meta.dir, "../src/sources/fixtures");

const ASSIGN_KEY = "test-assign-key-0001";
const SUMMARIZE_KEY = "test-summarize-key-0002";

/** Test-only prompts: the input as JSON. */
const PROMPTS: DriverPrompts = {
  assign: (input) => [{ role: "user", content: JSON.stringify(input) }],
  summarize: (input) => [{ role: "user", content: JSON.stringify(input) }],
};

const provider = (name: string, apiKeyRef?: string): Provider => ({
  name,
  baseUrl: `https://${name}.test/v1`,
  model: `${name}-model`,
  ...(apiKeyRef ? { apiKeyRef } : {}),
});

/** Each test key may go to its provider's own `.test` host (`provider` above). */
const HOSTS = Object.fromEntries(
  ["SET", "UNSET", "EMPTY", "TRAILING", "CRLF", "NUL", "TAB", "OK"].map((ref) => [
    ref,
    [`${ref === "SET" ? "a" : ref === "EMPTY" ? "b" : ref.toLowerCase()}.test`],
  ]),
);

describe("resolveProviders", () => {
  const secret = stringVars({ SET: "k1", EMPTY: "" });

  test("reads each key through the secret its apiKeyRef names", () => {
    expect(resolveProviders([provider("a", "SET"), provider("b")], secret, HOSTS)).toEqual([
      { name: "a", baseUrl: "https://a.test/v1", model: "a-model", apiKey: "k1" },
      { name: "b", baseUrl: "https://b.test/v1", model: "b-model" },
    ]);
  });

  test("a provider whose secret is unset or empty is left out, not called without its key", () => {
    const out = resolveProviders(
      [provider("a", "UNSET"), provider("b", "EMPTY"), provider("c")],
      secret,
      HOSTS,
    );
    expect(out.map((p) => p.name)).toEqual(["c"]);
  });

  test("a key is trimmed, and one with a control character inside is left out", () => {
    const read = stringVars({
      TRAILING: "k2\n",
      CRLF: "k3\r\nX-Injected: y",
      NUL: "k4\u0000z",
      TAB: "k5\tz",
    });
    const out = resolveProviders(
      ["TRAILING", "CRLF", "NUL", "TAB"].map((ref) => provider(ref.toLowerCase(), ref)),
      read,
      HOSTS,
    );
    expect(out.map((p) => [p.name, p.apiKey])).toEqual([["trailing", "k2"]]);
  });

  test("a key with CR/LF or NUL never reaches the chain's error", async () => {
    const key = "test-key-0003";
    // c has a clean key, so the chain runs and fails, and its error is read.
    const read = stringVars({ CRLF: `${key}\r\nX: y`, NUL: `${key}\u0000z`, OK: "test-key-ok" });
    const m = runModel(
      null,
      {
        assignProviders: [provider("crlf", "CRLF"), provider("nul", "NUL"), provider("ok", "OK")],
        summarizeProviders: [],
      },
      read,
      (async () => Response.json({})) as unknown as typeof fetch,
      PROMPTS,
      HOSTS,
    );
    const err = await m.assign?.assign({ echoes: [], topics: [] }).catch((e: Error) => e);
    expect(err instanceof Error).toBe(true);
    expect(String((err as Error).message).includes(key)).toBe(false);
  });
});

describe("a key goes only to its own provider's host (#414)", () => {
  const secret = stringVars({
    GROQ_API_KEY: "groq-key",
    PROBE_TOKEN: "probe",
    REPORT_TOKEN: "report",
    DESK_PASSWORD: "desk",
    OTHER: "other",
  });
  const at = (baseUrl: string, apiKeyRef: string): Provider => ({
    name: "p",
    baseUrl,
    model: "m",
    apiKeyRef,
  });
  const sent = (p: Provider, extra: Record<string, string[]> = {}) =>
    resolveProviders([p], secret, extra).map((r) => r.apiKey);

  test("a provider key reaches its own host over https", () => {
    expect(sent(at("https://api.groq.com/openai/v1", "GROQ_API_KEY"))).toEqual(["groq-key"]);
  });

  test("a provider key is not sent anywhere else", () => {
    for (const url of [
      "https://collect.attacker.test/v1",
      "https://api.groq.com.attacker.test/v1",
      "https://api.groq.com@attacker.test/v1",
      "https://user@api.groq.com/v1",
      "http://api.groq.com/openai/v1",
      "https://generativelanguage.googleapis.com/v1beta/openai",
      "http://127.0.0.1:8789/v1",
    ]) {
      expect([url, sent(at(url, "GROQ_API_KEY"))]).toEqual([url, []]);
    }
  });

  test("the app's own secrets and unknown names are never read as keys", () => {
    const read: string[] = [];
    const spy = (name: string) => {
      read.push(name);
      return secret(name);
    };
    for (const ref of ["PROBE_TOKEN", "REPORT_TOKEN", "DESK_PASSWORD", "OTHER"]) {
      const p = at("https://api.groq.com/openai/v1", ref);
      expect(resolveProviders([p], spy)).toEqual([]);
    }
    expect(read).toEqual([]);
  });

  test("BD_PROVIDER_KEYS adds a key for one host, and cannot name the app's secrets", () => {
    const extra = parseProviderKeyHosts(
      "OTHER=llm.example.org, PROBE_TOKEN=llm.example.org, DESK_PASSWORD=x.org, bad pair",
    );
    expect(extra).toEqual({ OTHER: ["llm.example.org"] });
    expect(parseProviderKeyHosts("OTHER=LLM.Example.org")).toEqual({ OTHER: ["llm.example.org"] });
    expect(sent(at("https://llm.example.org/v1", "OTHER"), extra)).toEqual(["other"]);
    expect(sent(at("https://elsewhere.org/v1", "OTHER"), extra)).toEqual([]);
    expect(
      sent(at("https://llm.example.org/v1", "PROBE_TOKEN"), { PROBE_TOKEN: ["llm.example.org"] }),
    ).toEqual([]);
  });

  test("a keyless provider is still called (a local model, the bridge)", () => {
    const p: Provider = {
      name: "bridge",
      baseUrl: "http://127.0.0.1:8789/v1",
      model: "local-agent",
    };
    expect(resolveProviders([p], secret)).toEqual([p]);
  });
});

describe("stringVars", () => {
  test("reads own non-empty strings only, never a binding or an inherited property", () => {
    const read = stringVars({ KEY: "v", DB: { prepare() {} }, EMPTY: "" });
    expect(read("KEY")).toBe("v");
    expect(read("DB")).toBeUndefined();
    expect(read("EMPTY")).toBeUndefined();
    expect(read("toString")).toBeUndefined();
    expect(read("MISSING")).toBeUndefined();
  });
});

describe("runModel", () => {
  const none = () => undefined;

  test("an empty chain gives no model for that task", () => {
    const m = runModel(null, { assignProviders: [], summarizeProviders: [] }, none, fetch, PROMPTS);
    expect(m).toEqual({
      assign: null,
      summarize: null,
      summarizeQueue: null,
      assignQueue: null,
      review: null,
    });
  });

  test("without prompts no chain is used, whatever the chains hold", () => {
    const chains = { assignProviders: [provider("a")], summarizeProviders: [provider("b")] };
    expect(runModel(null, chains, none, fetch)).toEqual({
      assign: null,
      summarize: null,
      summarizeQueue: null,
      assignQueue: null,
      review: null,
    });
  });

  test("review gets a model only with reviewProviders and a verdict prompt (#79)", () => {
    const chains = {
      assignProviders: [],
      summarizeProviders: [],
      reviewProviders: [provider("r")],
    };
    // No verdict prompt ships yet: the shipped prompts leave review skipped.
    expect(runModel(null, chains, none, fetch, PROMPTS).review).toBeNull();
    const asJson = (input: unknown) => [{ role: "user" as const, content: JSON.stringify(input) }];
    expect(runModel(null, chains, none, fetch, { verdict: asJson }).review).not.toBeNull();
    expect(
      runModel(null, { ...chains, reviewProviders: [] }, none, fetch, { verdict: asJson }).review,
    ).toBeNull();
    expect(runModel("fake", chains, none, fetch).review).not.toBeNull();
  });

  test("each task gets a model only when it has its own prompt, whatever the other has", () => {
    const chains = { assignProviders: [provider("a")], summarizeProviders: [provider("b")] };
    const asJson = (input: unknown) => [{ role: "user" as const, content: JSON.stringify(input) }];
    const summarizeOnly = runModel(null, chains, none, fetch, { summarize: asJson });
    expect(summarizeOnly.assign).toBeNull();
    expect(summarizeOnly.summarize).not.toBeNull();
    const assignOnly = runModel(null, chains, none, fetch, { assign: asJson });
    expect(assignOnly.assign).not.toBeNull();
    expect(assignOnly.summarize).toBeNull();
  });

  test("with the shipped prompts both tasks get a model", () => {
    const chains = { assignProviders: [provider("a")], summarizeProviders: [provider("b")] };
    const m = runModel(null, chains, none, fetch, pipelineConfig({}).prompts ?? null);
    expect(m.assign).not.toBeNull();
    expect(m.summarize).not.toBeNull();
    expect(SHIPPED.assign?.version).toBe("assign-v1");
  });

  test("each task gets a model only when its own chain has providers", () => {
    const m = runModel(
      null,
      { assignProviders: [provider("a")], summarizeProviders: [] },
      none,
      fetch,
      PROMPTS,
    );
    expect(m.assign).not.toBeNull();
    expect(m.summarize).toBeNull();
  });

  test("a chain whose every key is missing is skipped, as an empty one is (ADR 0023)", () => {
    // The shipped default chains name keys an installation may not have set.
    const m = runModel(
      null,
      { assignProviders: [provider("a", "UNSET")], summarizeProviders: [provider("b", "UNSET")] },
      none,
      fetch,
      PROMPTS,
    );
    expect(m.assign).toBeNull();
    expect(m.summarize).toBeNull();
  });

  test("fake ignores the chains", () => {
    const m = runModel("fake", { assignProviders: [], summarizeProviders: [] }, none, fetch);
    expect(m.assign).not.toBeNull();
    expect(m.summarize).not.toBeNull();
  });
});

/** A model endpoint per host that answers with the fake driver's output. */
function modelEndpoint() {
  const calls: { host: string; auth: string | null }[] = [];
  const impl = async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push({ host: url.host, auth: new Headers(init?.headers).get("authorization") });
    const body = JSON.parse(String(init?.body)) as { messages: { content: string }[] };
    const content = body.messages.at(-1)?.content ?? "null";
    // The shipped assign prompt puts the input between markers; the test prompts send it bare.
    const block = (name: string) =>
      JSON.parse(content.match(new RegExp(`<${name}>\\n(.*)\\n</${name}>`, "s"))?.[1] ?? "null");
    const data = content.includes("<echoes>")
      ? { echoes: block("echoes"), topics: block("topics") }
      : JSON.parse(content);
    const answer = url.host.startsWith("assign")
      ? fakeAssign(data as AssignInput)
      : fakeSummarize(data as SummarizeInput);
    return Response.json({ choices: [{ message: { content: JSON.stringify(answer) } }] });
  };
  return { fetch: impl as typeof fetch, calls };
}

function setup() {
  const { db, sqlite } = migratedDatabase();
  const { blobs, store } = memoryBlobs();
  let now = NOW;
  const read = (file: string) => {
    try {
      return readFileSync(join(FIXTURES, file), "utf8");
    } catch {
      return null;
    }
  };
  const model = modelEndpoint();
  const ports = {
    db,
    clock: { now: () => now },
    blobs,
    fetch: fixtureFetch(read, () => now),
    modelFetch: model.fetch,
    secret: stringVars({ ASSIGN_KEY, SUMMARIZE_KEY }),
  };
  /** `prompts`: the test's own (default), none (null), or the shipped ones ("shipped"). */
  const pipeline = (driver?: string, prompts: DriverPrompts | null | "shipped" = PROMPTS) => {
    const config = pipelineConfig({
      ...(driver ? { MODEL_DRIVER: driver } : {}),
      BD_PROVIDER_KEYS: "ASSIGN_KEY=assign.test,SUMMARIZE_KEY=summarize.test",
    });
    if (prompts === null) delete config.prompts;
    else if (prompts !== "shipped") config.prompts = prompts;
    return createPipeline(ports, config);
  };
  const output = <T>(slot: string, step: string): T => {
    const row = sqlite
      .query("SELECT output FROM run_steps WHERE slot = ? AND step = ?")
      .get(slot, step) as { output: string } | null;
    return JSON.parse(row?.output ?? "null") as T;
  };
  /** Every row of every table, as text. */
  const dump = () => {
    const tables = sqlite.query("SELECT name FROM sqlite_master WHERE type = 'table'").all() as {
      name: string;
    }[];
    return tables
      .map((t) => JSON.stringify(sqlite.query(`SELECT * FROM "${t.name}"`).all()))
      .join("\n");
  };
  const count = (sql: string, ...params: string[]) =>
    (sqlite.query(sql).get(...params) as { n: number }).n;
  return {
    orm: drizzleOver(db),
    store,
    model,
    pipeline,
    output,
    dump,
    count,
    setNow: (ms: number) => {
      now = ms;
    },
  };
}

describe("a run with chains from settings", () => {
  test("assign and summarize use their own chains; keys reach only the request header", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW - 1, {
      assignProviders: [provider("assign", "ASSIGN_KEY")],
      summarizeProviders: [provider("summarize", "SUMMARIZE_KEY")],
    });
    const result = await t.pipeline().tick();
    expect(result).toMatchObject({ slot: SLOT, status: "done" });

    const assign = t.output<AssignOutput>(SLOT, "assign");
    expect(assign.skipped).toBeUndefined();
    expect(assign.assigned).toBeGreaterThan(0);
    const summarize = t.output<SummarizeOutput>(SLOT, "summarize");
    expect(summarize.skipped).toBeUndefined();
    expect(summarize.drafted.length).toBeGreaterThan(0);
    expect(t.count("SELECT count(*) AS n FROM summaries")).toBeGreaterThan(0);

    // Each chain went to its own endpoint, with its own key.
    const byHost = new Map(t.model.calls.map((c) => [c.host, c.auth]));
    expect([...byHost.keys()].sort()).toEqual(["assign.test", "summarize.test"]);
    expect(byHost.get("assign.test")).toBe(`Bearer ${ASSIGN_KEY}`);
    expect(byHost.get("summarize.test")).toBe(`Bearer ${SUMMARIZE_KEY}`);

    // Neither key is in the database, the blobs or what the tick reports.
    const stored = [t.dump(), ...t.store.values(), JSON.stringify(result)].join("\n");
    // Booleans only, so a failure prints no stored text (invariant 6).
    expect([ASSIGN_KEY, SUMMARIZE_KEY].map((key) => stored.includes(key))).toEqual([false, false]);
    // The settings name the secrets, not their values.
    expect(stored.includes("ASSIGN_KEY")).toBe(true);
  });

  test("with no usable chain the model steps are skipped and the board still updates", async () => {
    const t = setup();
    // Run 1 with the fake model forms topics and writes the board.
    expect(await t.pipeline("fake").tick()).toMatchObject({ slot: SLOT, status: "done" });
    const points1 = t.count("SELECT count(*) AS n FROM wave_points WHERE slot = ?", SLOT);
    expect(points1).toBeGreaterThan(0);

    // Run 2 with the default settings: their chains name keys this test does not set.
    t.setNow(NOW + HOUR);
    expect(await t.pipeline().tick()).toMatchObject({ slot: SLOT_2, status: "done" });
    expect(t.model.calls).toEqual([]);
    expect(t.output<AssignOutput>(SLOT_2, "assign").skipped).toBe(true);
    expect(t.output<SummarizeOutput>(SLOT_2, "summarize")).toEqual({
      drafted: [],
      failed: [],
      skipped: true,
    });
    // No summarize model, so enrich fetches no page either.
    expect(t.output<EnrichOutput>(SLOT_2, "enrich").skipped).toBe(true);
    const steps = t.count(
      "SELECT count(*) AS n FROM run_steps WHERE slot = ? AND status = 'done'",
      SLOT_2,
    );
    expect(steps).toBe(STEP_NAMES.length);
    // Every topic is computed again; the waves get a point, and echo topics
    // with the same counts keep their last one (#449).
    expect(t.output<ComputeOutput>(SLOT_2, "compute").topics).toBe(points1);
    const up = (slot: string) =>
      t.count("SELECT count(*) AS n FROM wave_points WHERE slot = ? AND state = 'up'", slot);
    expect(up(SLOT)).toBeGreaterThan(0);
    expect(up(SLOT_2)).toBe(up(SLOT));
  });

  test("with the shipped prompts assign calls its chain at assign-v1", async () => {
    const t = setup();
    // Summarize's chain is empty, so its step is skipped: this test is about
    // the shipped assign prompt (summarize-v3 is tested in packages/judge).
    await changeSettings(t.orm, NOW - 1, {
      assignProviders: [provider("assign", "ASSIGN_KEY")],
      summarizeProviders: [],
    });
    expect(await t.pipeline(undefined, "shipped").tick()).toMatchObject({
      slot: SLOT,
      status: "done",
    });
    const hosts = new Set(t.model.calls.map((c) => c.host));
    expect([...hosts]).toEqual(["assign.test"]);
    const assign = t.output<AssignOutput>(SLOT, "assign");
    expect(assign.failedBatches).toBe(0);
    expect(assign.assigned).toBeGreaterThan(0);
    expect(t.output<SummarizeOutput>(SLOT, "summarize").skipped).toBe(true);
    expect(
      t.count("SELECT count(*) AS n FROM model_calls WHERE prompt_version = 'assign-v1'"),
    ).toBe(t.model.calls.length);
  });

  test("with chains set but no prompts no provider is called", async () => {
    const t = setup();
    await changeSettings(t.orm, NOW - 1, {
      assignProviders: [provider("assign", "ASSIGN_KEY")],
      summarizeProviders: [provider("summarize", "SUMMARIZE_KEY")],
    });
    expect(await t.pipeline(undefined, {}).tick()).toMatchObject({ slot: SLOT, status: "done" });
    expect(t.model.calls).toEqual([]);
    expect(t.output<AssignOutput>(SLOT, "assign").skipped).toBe(true);
    expect(t.output<SummarizeOutput>(SLOT, "summarize").skipped).toBe(true);
    expect(
      t.count("SELECT count(*) AS n FROM run_steps WHERE slot = ? AND status = 'done'", SLOT),
    ).toBe(STEP_NAMES.length);
  });
});

describe("modelTimeoutSeconds: how long one model call may take", () => {
  const timeouts = async (modelTimeoutSeconds?: number) => {
    const spy = spyOn(AbortSignal, "timeout");
    try {
      const m = runModel(
        null,
        {
          assignProviders: [provider("ok", "OK")],
          summarizeProviders: [],
          ...(modelTimeoutSeconds === undefined ? {} : { modelTimeoutSeconds }),
        },
        stringVars({ OK: "test-key-ok" }),
        (async () => Response.json({})) as unknown as typeof fetch,
        PROMPTS,
        HOSTS,
      );
      await m.assign?.assign({ echoes: [], topics: [] }).catch(() => null);
      return spy.mock.calls.map((c) => c[0]);
    } finally {
      spy.mockRestore();
    }
  };

  test("each call to a provider is given the setting's seconds", async () => {
    const ms = await timeouts(180);
    expect(ms.length).toBeGreaterThan(0);
    expect(new Set(ms)).toEqual(new Set([180_000]));
  });

  test("left out, the chain's own 60 seconds, the setting's default", async () => {
    expect(new Set(await timeouts())).toEqual(new Set([60_000]));
  });
});
