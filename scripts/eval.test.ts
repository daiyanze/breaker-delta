import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type AssignInput,
  type ChatMessage,
  fakeAssign,
  fakeSummarize,
  type Prompts,
  type SummarizeInput,
} from "../packages/judge/src/index.ts";
import {
  belowFloor,
  bindingStandIn,
  DEFAULT_MIN_CONTRACT,
  type EvalOptions,
  evaluated,
  inconclusive,
  isCommitted,
  MARKER,
  main,
  needed,
  parseMinContract,
  parseProviders,
  passed,
  report,
  runCandidates,
  runEval,
  spaced,
  type TaskResult,
  transient,
  unavailable,
} from "./eval.ts";
import { type AssignCase, CaseError, parseCase, type SummarizeCase } from "./eval-cases.ts";

/**
 * A stand-in prompt, not a real one (the shipped ones are #43's and #44's):
 * the task's name and the input as JSON. The stand-in model below reads it back.
 */
const standIn: Required<Pick<Prompts, "assign" | "summarize">> = {
  assign: {
    version: "stand-in-assign-1",
    messages: (input) => [
      { role: "system", content: "assign" },
      { role: "user", content: JSON.stringify(input) },
    ],
  },
  summarize: {
    version: "stand-in-summarize-1",
    messages: (input) => [
      { role: "system", content: "summarize" },
      { role: "user", content: JSON.stringify(input) },
    ],
  },
};

type Turn = "ok" | "bad" | number | ((input: never) => unknown);

/**
 * A stand-in OpenAI-compatible endpoint per host. Each request takes the next
 * turn of its host's queue: `ok` answers with the deterministic fake
 * (`fakeAssign`, `fakeSummarize`) for the input in the prompt, `bad` with
 * JSON that fails the contract, a number with that HTTP status, a function
 * with what it returns for the input.
 */
function standInModel(queues: Record<string, Turn[]>) {
  const keys: (string | null)[] = [];
  const impl = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    keys.push(new Headers(init?.headers).get("authorization"));
    const { messages } = JSON.parse(String(init?.body)) as { messages: ChatMessage[] };
    const task = messages[0]?.content;
    const input = JSON.parse(messages[1]?.content ?? "null");
    const turn = queues[new URL(String(url)).host]?.shift() ?? "ok";
    if (typeof turn === "number") return new Response("no", { status: turn });
    const answer =
      turn === "bad"
        ? { nope: true }
        : typeof turn === "function"
          ? turn(input as never)
          : task === "assign"
            ? fakeAssign(input as AssignInput)
            : fakeSummarize(input as SummarizeInput);
    return Response.json({ choices: [{ message: { content: JSON.stringify(answer) } }] });
  };
  return { fetch: impl as typeof fetch, keys };
}

const KEY = "sk-test-not-a-real-key";
const providers: EvalOptions["providers"] = {
  assign: [
    { name: "a", baseUrl: "https://a.test/v1", model: "m-a", apiKeyRef: "A_KEY" },
    { name: "b", baseUrl: "https://b.test/v1", model: "m-b" },
  ],
  summarize: [{ name: "a", baseUrl: "https://a.test/v1", model: "m-a", apiKeyRef: "A_KEY" }],
};
const secret = (name: string) => (name === "A_KEY" ? KEY : undefined);
/** The test keys go to the stand-in hosts only (#414). */
const HOSTS = { A_KEY: ["a.test"], C_KEY: ["c.test"] };

const assignCase = (id: string, labels?: Record<string, string>): AssignCase => ({
  id,
  input: {
    echoes: [
      { id: `${id}-e1`, title: "CASE-TEXT OpenAI releases GPT-6 model" },
      { id: `${id}-e2`, title: "CASE-TEXT Rust compiler announced" },
    ],
    topics: [{ id: "t1", name: "OpenAI GPT-6 launch" }],
  },
  ...(labels ? { labels } : {}),
});

const summarizeCase = (id: string): SummarizeCase => ({
  id,
  input: {
    name: "OpenAI GPT-6 launch",
    echoes: [
      { id: "e1", title: "CASE-TEXT OpenAI releases GPT-6", summary: "CASE-TEXT excerpt" },
      { id: "e2", title: "CASE-TEXT GPT-6 is out" },
    ],
    languages: ["en", "zh", "ja"],
  },
});

describe("runEval", () => {
  test("scores attend on the assign chain: the gate's answer against the owner's (#675)", async () => {
    const axes = (x: number) => () => ({
      type: "model_release",
      axes: { significance: x, novelty: x, credibility: x, resonance: x, actionability: x },
    });
    // c1: 80, passes. c2: 50 is within 12 of 55, a second vote of 50: holds.
    // c3: 20, holds, but the owner said pass. c4: no answer at all.
    const model = standInModel({
      "a.test": [axes(8), axes(5), axes(5), axes(2), "bad", "bad"],
      "b.test": ["bad", "bad"],
    });
    const attendCase = (id: string, expect: "pass" | "hold") => ({
      id,
      input: { echoes: [{ id: `${id}-e1`, title: "CASE-TEXT title" }] },
      expect,
    });
    const tasks = await runEval({
      prompts: {
        attend: {
          version: "stand-in-attend-1",
          messages: (input) => [
            { role: "system", content: "attend" },
            { role: "user", content: JSON.stringify(input) },
          ],
        },
      },
      cases: {
        assign: [],
        summarize: [],
        attend: [
          attendCase("c1", "pass"),
          attendCase("c2", "hold"),
          attendCase("c3", "pass"),
          attendCase("c4", "hold"),
        ],
      },
      providers,
      secret,
      providerKeyHosts: HOSTS,
      fetch: model.fetch,
    });
    const attend = tasks.find((t) => t.task === "attend");
    expect(attend?.status === "ran" && attend.prompt).toBe("stand-in-attend-1");
    expect(attend?.status === "ran" && attend.metrics).toMatchObject({
      contract: { n: 3, of: 4 },
      agreement: { n: 2, of: 3 },
      answeredBy: [
        { provider: "a", cases: ["c1", "c2", "c3"] },
        { provider: "b", cases: [] },
      ],
    });
    expect(attend?.status === "ran" && attend.metrics.citations).toBeUndefined();
  });

  test("scores assign through the chain: contract, citations, repair and fallback", async () => {
    // c1: a answers. c2: a's first answer fails the contract, the repair passes.
    // c3: a is down, b answers.
    const model = standInModel({ "a.test": ["ok", "bad", "ok", 500], "b.test": ["ok"] });
    const [assign, summarize] = await runEval({
      prompts: { assign: standIn.assign },
      cases: { assign: [assignCase("c1"), assignCase("c2"), assignCase("c3")], summarize: [] },
      providers,
      secret,
      providerKeyHosts: HOSTS,
      fetch: model.fetch,
    });
    expect(summarize).toEqual({ task: "summarize", status: "no-prompt" });
    expect(assign).toEqual({
      task: "assign",
      status: "ran",
      prompt: "stand-in-assign-1",
      cases: 3,
      providers: [
        { name: "a", model: "m-a" },
        { name: "b", model: "m-b" },
      ],
      metrics: {
        contract: { n: 3, of: 3 },
        citations: { n: 6, of: 6 },
        repaired: { n: 1, of: 3 },
        fallback: { n: 1, of: 3 },
        answeredBy: [
          { provider: "a", cases: ["c1", "c2"] },
          { provider: "b", cases: ["c3"] },
        ],
        unanswered: {},
        tried: [],
      },
    });
    expect(model.keys).toEqual([
      `Bearer ${KEY}`,
      `Bearer ${KEY}`,
      `Bearer ${KEY}`,
      `Bearer ${KEY}`,
      null,
    ]);
  });

  test("an assignment the pipeline would reject is not a valid citation; a dead chain is a contract miss", async () => {
    const offList = (input: AssignInput) => ({
      assignments: [
        { echoId: input.echoes[0]?.id, topicId: "t-not-shortlisted" },
        { echoId: input.echoes[1]?.id, newTopic: { name: "see https://example.com" } },
      ],
    });
    const model = standInModel({ "a.test": [offList, 500], "b.test": [500] });
    const [assign] = await runEval({
      prompts: { assign: standIn.assign },
      cases: { assign: [assignCase("c1"), assignCase("c2")], summarize: [] },
      providers,
      secret,
      providerKeyHosts: HOSTS,
      fetch: model.fetch,
    });
    expect(assign?.status === "ran" && assign.metrics).toMatchObject({
      contract: { n: 1, of: 2 },
      citations: { n: 0, of: 4 },
      repaired: { n: 0, of: 1 },
      answeredBy: [
        { provider: "a", cases: ["c1"] },
        { provider: "b", cases: [] },
      ],
      unanswered: { "http-500": ["c2"] },
      tried: [
        {
          case: "c2",
          failures: [
            { provider: "a", failure: "http-500" },
            { provider: "b", failure: "http-500" },
          ],
        },
      ],
    });
  });

  test("agreement counts labelled echoes placed as the owner labelled them", async () => {
    // The fake places e1 in t1 (shared words) and e2 in a new topic.
    const [assign] = await runEval({
      prompts: { assign: standIn.assign },
      cases: {
        assign: [
          assignCase("c1", { "c1-e1": "t1", "c1-e2": "new" }),
          assignCase("c2", { "c2-e1": "new" }),
          assignCase("c3"),
        ],
        summarize: [],
      },
      providers,
      secret,
      providerKeyHosts: HOSTS,
      fetch: standInModel({}).fetch,
    });
    expect(assign?.status === "ran" && assign.metrics.agreement).toEqual({ n: 2, of: 3 });
  });

  test("scope labels give blocked and wrongly blocked (issue 655)", async () => {
    // The stand-in answers like the fake: no scope, so nothing is blocked.
    const sent: unknown[] = [];
    const model = standInModel({});
    const [assign] = await runEval({
      prompts: { assign: standIn.assign },
      cases: {
        assign: [
          { ...assignCase("c1"), scopes: { "c1-e1": "pass", "c1-e2": "block" } },
          { ...assignCase("c2"), scopes: { "c2-e2": "block" } },
        ],
        summarize: [],
      },
      providers,
      secret,
      providerKeyHosts: HOSTS,
      fetch: (async (url: string | URL | Request, init?: RequestInit) => {
        sent.push(init?.body);
        return model.fetch(url, init);
      }) as typeof fetch,
    });
    expect(assign?.status === "ran" && assign.metrics.blocked).toEqual({ n: 0, of: 2 });
    expect(assign?.status === "ran" && assign.metrics.wronglyBlocked).toEqual({ n: 0, of: 1 });
    // The default categories go with every case, as the step sends them.
    const body = JSON.parse(String(sent[0])) as { messages: { content: string }[] };
    const data = JSON.parse(body.messages[1]?.content ?? "{}") as { categories?: string[] };
    expect(data.categories?.slice(0, 2)).toEqual(["models", "agents"]);
  });

  test("scores summarize: citations, languages and the validate step's verdict", async () => {
    const english = (input: SummarizeInput) => ({
      ...fakeSummarize(input),
      texts: fakeSummarize(input).texts.slice(0, 1),
    });
    const unknownId = (input: SummarizeInput) => ({
      ...fakeSummarize(input),
      evidenceEchoIds: ["e-not-offered"],
    });
    const model = standInModel({ "a.test": ["ok", english, unknownId, "ok"] });
    const [, summarize] = await runEval({
      prompts: { summarize: standIn.summarize },
      cases: {
        assign: [],
        summarize: ["s1", "s2", "s3", "s4"].map((id) => summarizeCase(id)),
      },
      providers,
      secret,
      providerKeyHosts: HOSTS,
      fetch: model.fetch,
    });
    expect(summarize?.status === "ran" && summarize.metrics).toEqual({
      contract: { n: 4, of: 4 },
      citations: { n: 3, of: 4 },
      languages: { n: 3, of: 4 },
      publishable: { n: 2, of: 4 },
      repaired: { n: 0, of: 4 },
      fallback: { n: 0, of: 4 },
      answeredBy: [{ provider: "a", cases: ["s1", "s2", "s3", "s4"] }],
      unanswered: {},
      tried: [],
    });
  });

  test("an unanswered case is counted under why the chain's last provider failed; no error text reaches the result", async () => {
    const badFlag = (input: SummarizeInput) => ({
      ...fakeSummarize(input),
      riskFlags: ["LEAK-MARKER"],
    });
    // Per case, provider a then b (an invalid answer gets one repair):
    // k1: a 429, b 429. k2: a 503, b 400. k3: a not JSON twice, b off-contract twice.
    // k4: a 500, b not JSON twice. k5: a times out, b's fetch fails. k6: a and b empty.
    const queues: Record<string, unknown[]> = {
      "a.test": [429, 503, "garbage", "garbage", 500, "timeout", "empty"],
      "b.test": [429, 400, badFlag, badFlag, "garbage", "garbage", "network", "empty"],
    };
    const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
      const host = new URL(String(url)).host;
      const turn = queues[host]?.[0];
      if (typeof turn === "string") {
        queues[host]?.shift();
        if (turn === "timeout") throw new DOMException("LEAK-MARKER timed out", "TimeoutError");
        if (turn === "network") throw new TypeError("LEAK-MARKER fetch failed");
        const content = turn === "empty" ? "" : "LEAK-MARKER, not JSON";
        return Response.json({ choices: [{ message: { content } }] });
      }
      return standInModel(queues as Record<string, Turn[]>).fetch(url, init);
    }) as typeof fetch;
    const tasks = await runEval({
      prompts: { summarize: standIn.summarize },
      cases: {
        assign: [],
        summarize: ["k1", "k2", "k3", "k4", "k5", "k6"].map((id) => summarizeCase(id)),
      },
      providers: {
        assign: [],
        summarize: [
          { name: "a", baseUrl: "https://a.test/v1", model: "m-a" },
          { name: "b", baseUrl: "https://b.test/v1", model: "m-b" },
        ],
      },
      secret: () => undefined,
      fetch: fetchImpl,
    });
    const [, summarize] = tasks;
    expect(summarize?.status === "ran" && summarize.metrics.unanswered).toEqual({
      "http-400": ["k2"],
      "http-429": ["k1"],
      network: ["k5"],
      empty: ["k6"],
      "not-json": ["k4"],
      schema: ["k3"],
    });
    // Keys in report order: HTTP statuses by number, then the kinds' order.
    expect(Object.keys(summarize?.status === "ran" ? summarize.metrics.unanswered : {})).toEqual([
      "http-400",
      "http-429",
      "network",
      "empty",
      "not-json",
      "schema",
    ]);
    expect(summarize?.status === "ran" && summarize.metrics.tried).toEqual([
      {
        case: "k1",
        failures: [
          { provider: "a", failure: "http-429" },
          { provider: "b", failure: "http-429" },
        ],
      },
      {
        case: "k2",
        failures: [
          { provider: "a", failure: "http-503" },
          { provider: "b", failure: "http-400" },
        ],
      },
      {
        case: "k3",
        failures: [
          { provider: "a", failure: "not-json" },
          { provider: "b", failure: "schema" },
        ],
      },
      {
        case: "k4",
        failures: [
          { provider: "a", failure: "http-500" },
          { provider: "b", failure: "not-json" },
        ],
      },
      {
        case: "k5",
        failures: [
          { provider: "a", failure: "timeout" },
          { provider: "b", failure: "network" },
        ],
      },
      {
        case: "k6",
        failures: [
          { provider: "a", failure: "empty" },
          { provider: "b", failure: "empty" },
        ],
      },
    ]);
    expect(summarize?.status === "ran" && summarize.metrics.contract).toEqual({ n: 0, of: 6 });
    const md = report({ tasks });
    expect(md).toContain("- summarize answered by: a 0; b 0\n");
    expect(md).toContain(
      "- summarize unanswered, by why the last provider failed: `http-400` 1 (`k2`); `http-429` 1 (`k1`); `network` 1 (`k5`); `empty` 1 (`k6`); `not-json` 1 (`k4`); `schema` 1 (`k3`)\n",
    );
    expect(md).toContain(
      "- summarize unanswered, why each provider failed: `k1` (a `http-429`, b `http-429`); `k2` (a `http-503`, b `http-400`); `k3` (a `not-json`, b `schema`); `k4` (a `http-500`, b `not-json`); `k5` (a `timeout`, b `network`); `k6` (a `empty`, b `empty`)\n",
    );
    // The errors held the marker (zod quotes an invalid enum value); none reaches the result.
    expect(md.includes("LEAK-MARKER")).toBe(false);
    expect(JSON.stringify(tasks).includes("LEAK-MARKER")).toBe(false);
  });

  test("a chain that times out is counted as timeout", async () => {
    const fetchImpl = (async () => {
      throw new DOMException("LEAK-MARKER", "TimeoutError");
    }) as unknown as typeof fetch;
    const [, summarize] = await runEval({
      prompts: { summarize: standIn.summarize },
      cases: { assign: [], summarize: [summarizeCase("t1")] },
      providers,
      secret,
      providerKeyHosts: HOSTS,
      fetch: fetchImpl,
    });
    expect(summarize?.status === "ran" && summarize.metrics.unanswered).toEqual({
      timeout: ["t1"],
    });
  });

  test("a page in a case reaches the model, and its words count as the validate step counts them", async () => {
    const paged: SummarizeCase = {
      id: "p1",
      input: {
        ...summarizeCase("p1").input,
        echoes: [
          {
            id: "e1",
            title: "CASE-TEXT title",
            summary: "CASE-TEXT excerpt",
            page: "see beta.example",
          },
        ],
      },
    };
    // An address from the page only: the validate step checks against titles
    // and excerpts (`referenceText`), so it is discarded there and here.
    const fromPage = (input: SummarizeInput) => {
      const r = fakeSummarize(input);
      return { ...r, texts: r.texts.map((t) => ({ ...t, body: `${t.body} beta.example` })) };
    };
    const seen: unknown[] = [];
    const model = standInModel({
      "a.test": [
        (input: SummarizeInput) => {
          seen.push(input);
          return fromPage(input);
        },
      ],
    });
    const [, summarize] = await runEval({
      prompts: { summarize: standIn.summarize },
      cases: { assign: [], summarize: [paged] },
      providers,
      secret,
      providerKeyHosts: HOSTS,
      fetch: model.fetch,
    });
    expect(seen).toEqual([paged.input]);
    expect(summarize?.status === "ran" && summarize.metrics.publishable).toEqual({ n: 0, of: 1 });
  });

  test("a prompt with no cases, or with no provider key, is not evaluated", async () => {
    const tasks = await runEval({
      prompts: standIn,
      cases: { assign: [], summarize: [summarizeCase("s1")] },
      providers,
      secret: () => undefined,
      fetch: standInModel({}).fetch,
    });
    expect(tasks).toEqual([
      { task: "assign", status: "no-cases", prompt: "stand-in-assign-1" },
      {
        task: "summarize",
        status: "no-provider",
        prompt: "stand-in-summarize-1",
        cases: 1,
        keys: ["A_KEY"],
      },
      { task: "attend", status: "no-prompt" },
    ]);
    expect(report({ tasks })).toContain("set `A_KEY`");
  });
});

describe("report", () => {
  test("names the provider that answered: a count per provider, case ids for the fallbacks", async () => {
    // c1: a answers. c2 and c3: a is down (503), b answers.
    const model = standInModel({ "a.test": ["ok", 503, 503] });
    const tasks = await runEval({
      prompts: { assign: standIn.assign },
      cases: { assign: [assignCase("c1"), assignCase("c2"), assignCase("c3")], summarize: [] },
      providers,
      secret,
      providerKeyHosts: HOSTS,
      fetch: model.fetch,
    });
    const md = report({ tasks });
    expect(md).toContain("- assign answered by: a 1; b 2 (`c2`, `c3`)\n");
    expect(md).toContain("- assign unanswered: none\n");
    expect(md).not.toContain("why each provider failed");
  });

  test("holds numbers, versions and provider names, never answers, case text or keys", async () => {
    const leaky = (input: AssignInput) => ({
      assignments: input.echoes.map((e) => ({ echoId: e.id, newTopic: { name: "LEAK-MARKER" } })),
    });
    const tasks = await runEval({
      prompts: standIn,
      cases: { assign: [assignCase("c1")], summarize: [summarizeCase("s1")] },
      providers,
      secret,
      providerKeyHosts: HOSTS,
      fetch: standInModel({ "a.test": [leaky, "bad", "bad"] }).fetch,
    });
    const md = report({ sha: "0123456789abcdef", tasks });
    expect(md.startsWith(`${MARKER}\n### Eval for 0123456\n`)).toBe(true);
    expect(md).toContain("| assign | `stand-in-assign-1` | 1 | 1/1 (100%) | 2/2 (100%) |");
    expect(md).toContain("| summarize | `stand-in-summarize-1` | 1 | 0/1 (0%) | 0/0 |");
    expect(md).toContain("- assign chain: a `m-a`, b `m-b`");
    for (const text of [md, JSON.stringify(tasks)]) {
      expect(text).not.toContain("LEAK-MARKER");
      expect(text).not.toContain("CASE-TEXT");
      expect(text).not.toContain(KEY);
      expect(text).not.toContain("invalid");
    }
  });
});

describe("contract floor", () => {
  /** An evaluated assign task whose contract is `n` out of `of`. */
  const ran = (n: number, of: number): TaskResult => ({
    task: "assign",
    status: "ran",
    prompt: "stand-in-assign-1",
    cases: of,
    providers: [{ name: "a", model: "m-a" }],
    metrics: {
      contract: { n, of },
      citations: { n: 0, of: 0 },
      repaired: { n: 0, of: n },
      fallback: { n: 0, of: n },
      answeredBy: [],
      unanswered: {},
      tried: [],
    },
  });

  test("the default is the owner's 3/6", () => {
    expect(DEFAULT_MIN_CONTRACT).toBe(0.5);
    expect(needed(0.5, 6)).toBe(3);
  });

  test("at the floor passes, above passes, below fails", () => {
    expect(belowFloor(ran(3, 6), 0.5)).toBe(false);
    expect(belowFloor(ran(4, 6), 0.5)).toBe(false);
    expect(belowFloor(ran(6, 6), 0.5)).toBe(false);
    expect(belowFloor(ran(2, 6), 0.5)).toBe(true);
    expect(belowFloor(ran(0, 6), 0.5)).toBe(true);
    expect(passed([ran(3, 6)], 0.5)).toBe(true);
    expect(passed([ran(2, 6)], 0.5)).toBe(false);
  });

  /** `ran(n, of)` with `lost` cases every provider failed with `failure`. */
  const lostTo = (n: number, of: number, lost: number, failure: string): TaskResult => {
    const t = ran(n, of);
    if (t.status !== "ran") throw new Error("not ran");
    t.metrics.tried = Array.from({ length: lost }, (_, k) => ({
      case: `c${k}`,
      failures: [
        { provider: "a", failure },
        { provider: "b", failure: "http-503" },
      ],
    }));
    return t;
  };

  test("transient failures: rate limit, server error, timeout, network; not 404 or a bad answer (#468)", () => {
    for (const f of ["http-429", "http-500", "http-503", "http-5xx", "timeout", "network"]) {
      expect(transient(f)).toBe(true);
    }
    for (const f of [
      "http-404",
      "http-400",
      "http-401",
      "http-403",
      "http-413",
      "http-4xx",
      "schema",
      "not-json",
      "empty",
      "other",
    ]) {
      expect(transient(f)).toBe(false);
    }
  });

  test("cases lost to unavailable providers leave the floor's count (#468)", () => {
    // 7 cases, 3 lost: 2 of the other 4 pass the floor; 1 does not.
    expect(unavailable(lostTo(2, 7, 3, "http-429"))).toBe(3);
    expect(belowFloor(lostTo(2, 7, 3, "http-429"), 0.5)).toBe(false);
    expect(belowFloor(lostTo(1, 7, 3, "http-429"), 0.5)).toBe(true);
    // A 404 counts: the model chosen is wrong.
    expect(unavailable(lostTo(2, 7, 3, "http-404"))).toBe(0);
    expect(belowFloor(lostTo(2, 7, 3, "http-404"), 0.5)).toBe(true);
  });

  test("a case one provider failed for another reason is not unavailable (#468)", () => {
    const t = lostTo(0, 7, 1, "schema");
    expect(unavailable(t)).toBe(0);
  });

  test("more than half the cases lost: inconclusive, never below the floor, still passes (#468)", () => {
    // 0 of the 1 left would be below the floor if it were counted.
    const t = lostTo(0, 7, 6, "http-429");
    expect(inconclusive(t)).toBe(true);
    expect(belowFloor(t, 0.5)).toBe(false);
    expect(passed([t], 0.5)).toBe(true);
    expect(inconclusive(lostTo(4, 7, 3, "http-429"))).toBe(false);
  });

  test("exactly half lost is not inconclusive: the floor counts the other half (#475 review)", () => {
    expect(inconclusive(lostTo(2, 8, 4, "http-429"))).toBe(false);
    expect(belowFloor(lostTo(2, 8, 4, "http-429"), 0.5)).toBe(false);
    expect(belowFloor(lostTo(1, 8, 4, "http-429"), 0.5)).toBe(true);
    expect(inconclusive(lostTo(0, 8, 5, "http-429"))).toBe(true);
  });

  test("rounds up to whole cases: 7 cases need 4", () => {
    expect(needed(0.5, 7)).toBe(4);
    expect(belowFloor(ran(3, 7), 0.5)).toBe(true);
    expect(belowFloor(ran(4, 7), 0.5)).toBe(false);
  });

  test("a rate equal to the floor is not below it, despite floating point", () => {
    // 0.3 * 10 is 3.0000000000000004; 3/10 is exactly 0.3.
    expect(needed(0.3, 10)).toBe(3);
    expect(belowFloor(ran(3, 10), 0.3)).toBe(false);
    expect(belowFloor(ran(0, 6), 0)).toBe(false);
    expect(belowFloor(ran(5, 6), 1)).toBe(true);
  });

  test("a task with no cases, no provider or no prompt is unchanged by the floor", () => {
    const others: TaskResult[] = [
      { task: "assign", status: "no-cases", prompt: "stand-in-assign-1" },
      { task: "summarize", status: "no-provider", prompt: "p", cases: 1, keys: ["A_KEY"] },
    ];
    for (const t of others) expect(belowFloor(t, 1)).toBe(false);
    expect(passed(others, 0)).toBe(evaluated(others));
    expect(passed(others, 0)).toBe(false);
    const none: TaskResult[] = [{ task: "assign", status: "no-prompt" }];
    expect(passed(none, 1)).toBe(true);
  });

  test("the report says when a task is below the floor, in numbers only", () => {
    const below = report({ minContract: 0.5, tasks: [ran(3, 7)] });
    expect(below).toContain(
      "- assign: contract 3/7 is below the floor of 0.5 (at least 4/7). **Below the floor.**\n",
    );
    expect(report({ tasks: [ran(2, 6)] })).toContain("below the floor of 0.5 (at least 3/6)");
    expect(report({ minContract: 0.5, tasks: [ran(4, 7)] })).not.toContain("below the floor");
  });

  test("parses --min-contract as a plain decimal from 0 to 1", () => {
    expect(parseMinContract("0.5")).toBe(0.5);
    expect(parseMinContract("0")).toBe(0);
    expect(parseMinContract("1")).toBe(1);
    expect(parseMinContract("1.0")).toBe(1);
    expect(parseMinContract(".75")).toBe(0.75);
    for (const bad of ["", " ", "1.5", "2", "-0.1", "+0.5", "abc", "1e-1", "0x1", "0.5.1", "NaN"])
      expect(parseMinContract(bad)).toBeNull();
  });
});

describe("main", () => {
  function workspace() {
    const dir = mkdtempSync(join(tmpdir(), "bd-eval-"));
    const cases = join(dir, "cases");
    mkdirSync(join(cases, "assign"), { recursive: true });
    const { id, ...body } = assignCase("c1");
    writeFileSync(
      join(cases, "assign", `${id}.json`),
      JSON.stringify({ synthetic: true, ...body }),
    );
    writeFileSync(
      join(dir, "providers.json"),
      JSON.stringify({ assign: providers.assign.slice(0, 1) }),
    );
    const lines: string[] = [];
    const args = (...more: string[]) => [
      "--cases",
      cases,
      "--providers",
      join(dir, "providers.json"),
      ...more,
    ];
    return { dir, cases, lines, args, out: (l: string) => lines.push(l) };
  }

  test("evaluates the cases on disk and writes the report and the JSON", async () => {
    const w = workspace();
    const code = await main(
      w.args(
        "--report",
        join(w.dir, "r.md"),
        "--json",
        join(w.dir, "r.json"),
        "--sha",
        "abcdef1234",
      ),
      {
        out: w.out,
        env: { A_KEY: KEY, BD_PROVIDER_KEYS: "A_KEY=a.test,C_KEY=c.test" },
        fetch: standInModel({}).fetch,
        prompts: { assign: standIn.assign },
      },
    );
    expect(code).toBe(0);
    const md = readFileSync(join(w.dir, "r.md"), "utf8");
    expect(md).toContain("### Eval for abcdef1");
    expect(md).toContain("| assign | `stand-in-assign-1` | 1 | 1/1 (100%) |");
    expect(JSON.parse(readFileSync(join(w.dir, "r.json"), "utf8")).tasks[0].status).toBe("ran");
    expect(w.lines.join("\n")).toBe(md.trimEnd());
  });

  test("exits 1 when a shipped prompt could not be evaluated, 0 when none ships", async () => {
    const w = workspace();
    const io = { out: w.out, env: {}, fetch: standInModel({}).fetch };
    expect(await main(w.args(), { ...io, prompts: { assign: standIn.assign } })).toBe(1);
    expect(await main(w.args(), { ...io, prompts: { summarize: standIn.summarize } })).toBe(1);
    expect(await main(w.args(), { ...io, prompts: {} })).toBe(0);
  });

  test("exits 3 and says inconclusive when the provider rate-limits every case (#468)", async () => {
    const w = workspace();
    const code = await main(w.args("--report", join(w.dir, "r.md")), {
      out: w.out,
      env: { A_KEY: KEY, BD_PROVIDER_KEYS: "A_KEY=a.test,C_KEY=c.test" },
      fetch: standInModel({ "a.test": Array.from({ length: 20 }, () => 429) }).fetch,
      prompts: { assign: standIn.assign },
    });
    expect(code).toBe(3);
    const md = readFileSync(join(w.dir, "r.md"), "utf8");
    expect(md).toContain(
      "providers unavailable (rate limit, server error, timeout or network) for 1/1 cases",
    );
    expect(md).toContain("**Inconclusive");
    expect(md).not.toContain("**Below the floor.**");
  });

  test("an invalid answer whose repair hits a 429 counts as schema, not unavailable (#475 review)", async () => {
    const w = workspace();
    const code = await main(w.args("--report", join(w.dir, "r.md")), {
      out: w.out,
      env: { A_KEY: KEY, BD_PROVIDER_KEYS: "A_KEY=a.test,C_KEY=c.test" },
      fetch: standInModel({ "a.test": ["bad", 429] }).fetch,
      prompts: { assign: standIn.assign },
    });
    expect(code).toBe(1);
    const md = readFileSync(join(w.dir, "r.md"), "utf8");
    expect(md).toContain("`schema`");
    expect(md).toContain("**Below the floor.**");
    expect(md).not.toContain("Inconclusive");
  });

  test("some cases lost but not most: exit 3, the floor over the rest, and the report says so (#475 review)", async () => {
    const w = workspace();
    for (const id of ["c2", "c3"]) {
      const { id: _, ...body } = assignCase(id);
      writeFileSync(
        join(w.cases, "assign", `${id}.json`),
        JSON.stringify({ synthetic: true, ...body }),
      );
    }
    // Case order: c1, c2, c3. c1 answers; c2 is rate-limited (with its
    // retry); c3 answers. 1 of 3 lost.
    const code = await main(w.args("--report", join(w.dir, "r.md")), {
      out: w.out,
      env: { A_KEY: KEY, BD_PROVIDER_KEYS: "A_KEY=a.test,C_KEY=c.test" },
      fetch: standInModel({ "a.test": ["ok", 429, "ok"] }).fetch,
      prompts: { assign: standIn.assign },
    });
    expect(code).toBe(3);
    const md = readFileSync(join(w.dir, "r.md"), "utf8");
    expect(md).toContain("1/3 cases left out of the floor: providers unavailable");
    expect(md).toContain("**Not fully measured");
    expect(md).not.toContain("Inconclusive");
  });

  test("exits 1 when an evaluated task is below the contract floor", async () => {
    const w = workspace();
    const run = (...more: string[]) =>
      main(w.args("--json", join(w.dir, "r.json"), ...more), {
        out: w.out,
        env: { A_KEY: KEY, BD_PROVIDER_KEYS: "A_KEY=a.test,C_KEY=c.test" },
        // The one case's answer fails the contract, and so does its repair: 0/1.
        fetch: standInModel({ "a.test": ["bad", "bad"] }).fetch,
        prompts: { assign: standIn.assign },
      });
    expect(await run()).toBe(1);
    expect(JSON.parse(readFileSync(join(w.dir, "r.json"), "utf8")).minContract).toBe(0.5);
    expect(w.lines.join("\n")).toContain("contract 0/1 is below the floor of 0.5 (at least 1/1)");
    expect(await run("--min-contract", "0")).toBe(0);
    expect(JSON.parse(readFileSync(join(w.dir, "r.json"), "utf8")).minContract).toBe(0);
  });

  test("exits 2 on a --min-contract that is not from 0 to 1, before running anything", async () => {
    // `=` because parseArgs refuses a separate value that starts with a dash.
    for (const bad of ["1.5", "-1", "half", ""]) {
      const w = workspace();
      const model = standInModel({});
      const code = await main(w.args(`--min-contract=${bad}`), {
        out: w.out,
        env: { A_KEY: KEY, BD_PROVIDER_KEYS: "A_KEY=a.test,C_KEY=c.test" },
        fetch: model.fetch,
        prompts: { assign: standIn.assign },
      });
      expect(code).toBe(2);
      expect(w.lines).toEqual(["--min-contract must be a number from 0 to 1"]);
      expect(model.keys).toEqual([]);
    }
  });

  test("exits 2 on a malformed command line, before running anything", async () => {
    // parseArgs refuses a separate value that starts with a dash, and a
    // missing value: both are exit 2 like a bad value, never 1.
    for (const argv of [["--min-contract", "-0.5"], ["--min-contract"], ["--nope"]]) {
      const w = workspace();
      const model = standInModel({});
      const code = await main([...w.args(), ...argv], {
        out: w.out,
        env: { A_KEY: KEY, BD_PROVIDER_KEYS: "A_KEY=a.test,C_KEY=c.test" },
        fetch: model.fetch,
        prompts: { assign: standIn.assign },
      });
      expect(code).toBe(2);
      expect(w.lines).toEqual(["bad arguments: see --help"]);
      expect(model.keys).toEqual([]);
    }
  });

  test("exits 2 on a case that does not fit the format, naming the file and path only", async () => {
    const w = workspace();
    writeFileSync(
      join(w.cases, "assign", "bad.json"),
      JSON.stringify({
        synthetic: true,
        input: { echoes: [{ id: "e1", title: "CASE-TEXT", url: "https://x.test/a" }], topics: [] },
      }),
    );
    const code = await main(w.args(), { out: w.out, env: {}, prompts: {} });
    expect(code).toBe(2);
    expect(w.lines).toEqual([
      `${join("assign", "bad.json")}: input.echoes.0.url: is not part of the case format`,
    ]);
  });

  test("the shipped cases and providers file read", async () => {
    const lines: string[] = [];
    // Cases from the repository and the shipped prompts; with no key set no
    // provider is left, so no call is made and the run is not evaluated.
    let called = false;
    const code = await main([], {
      out: (l) => lines.push(l),
      env: {},
      fetch: (async () => {
        called = true;
        return Response.json({});
      }) as unknown as typeof fetch,
    });
    expect(called).toBe(false);
    expect(code).toBe(1);
    expect(lines.join("\n")).toMatch(/assign: prompt `assign-v2`, \d+ cases, but no provider/);
    expect(lines.join("\n")).toMatch(
      /summarize: prompt `summarize-v4`, \d+ cases, but no provider/,
    );
  });
});

describe("parseCase", () => {
  const ok = {
    synthetic: true as const,
    input: { echoes: [{ id: "e1", title: "x" }], topics: [{ id: "t1", name: "y" }] },
  };

  test("reads an assign case with labels", () => {
    expect(parseCase("assign", "c1", { ...ok, labels: { e1: "t1" } })).toEqual({
      id: "c1",
      ...ok,
      labels: { e1: "t1" },
    });
    expect(
      parseCase("assign", "c1", { frozenFrom: "s", input: ok.input, labels: { e1: "new" } }),
    ).toEqual({ id: "c1", frozenFrom: "s", input: ok.input, labels: { e1: "new" } });
  });

  const refused: [string, "assign" | "summarize", unknown, string][] = [
    ["a key the format does not name", "assign", { ...ok, note: "x" }, "note: is not part of"],
    [
      "a URL on an echo",
      "assign",
      { synthetic: true, input: { echoes: [{ id: "e1", title: "x", url: "u" }], topics: [] } },
      "input.echoes.0.url",
    ],
    [
      "a source on a topic",
      "assign",
      {
        synthetic: true,
        input: {
          echoes: [{ id: "e1", title: "x" }],
          topics: [{ id: "t", name: "n", source: "s" }],
        },
      },
      "input.topics.0.source",
    ],
    [
      "no echoes",
      "assign",
      { synthetic: true, input: { echoes: [], topics: [] } },
      "at least one echo",
    ],
    [
      "an echo twice",
      "assign",
      {
        synthetic: true,
        input: {
          echoes: [
            { id: "e1", title: "x" },
            { id: "e1", title: "y" },
          ],
          topics: [],
        },
      },
      "appears twice",
    ],
    ["a label for a topic not shortlisted", "assign", { ...ok, labels: { e1: "t9" } }, "labels.e1"],
    [
      "a label for an echo not in the case",
      "assign",
      { ...ok, labels: { e9: "new" } },
      "labels.e9",
    ],
    ["labels on summarize", "summarize", { synthetic: true, labels: {} }, "only assign"],
    [
      "a language not enabled",
      "summarize",
      {
        synthetic: true,
        input: { name: "n", echoes: [{ id: "e1", title: "x" }], languages: ["fr"] },
      },
      "input.languages.0",
    ],
    [
      "a blank title",
      "assign",
      { synthetic: true, input: { echoes: [{ id: "e1", title: " " }], topics: [] } },
      "title",
    ],
  ];
  for (const [what, task, json, message] of refused) {
    test(`refuses ${what}`, () => {
      expect(() => parseCase(task, "c1", json)).toThrow(CaseError);
      expect(() => parseCase(task, "c1", json)).toThrow(message);
    });
  }

  test("refuses an id that is not a plain file name", () => {
    expect(() => parseCase("assign", "../x", ok)).toThrow(CaseError);
  });
});

describe("parseProviders", () => {
  test("reads the chains and refuses a key written into the file", () => {
    expect(parseProviders({ assign: providers.assign })).toEqual({
      assign: providers.assign,
      summarize: [],
    });
    expect(() =>
      parseProviders({
        assign: [{ name: "a", baseUrl: "https://a.test", model: "m", apiKey: "sk" }],
      }),
    ).toThrow("assign.0 is not a provider");
    expect(() => parseProviders({ classify: [] })).toThrow("classify is not a task");
  });

  test("the shipped file reads, and names its keys by reference only", () => {
    const file = parseProviders(JSON.parse(readFileSync("evals/providers.json", "utf8")));
    // Workers AI over the binding needs no key (#447); every other provider names one.
    for (const p of [...file.assign, ...file.summarize])
      if (p.baseUrl !== "workers-ai://binding") expect(p.apiKeyRef).toMatch(/^[A-Z_]+$/);
  });
});

describe("isCommitted", () => {
  test("is the repository's evals/cases folder, however it is named", () => {
    expect(isCommitted("evals/cases")).toBe(true);
    expect(isCommitted(join(import.meta.dir, "..", "evals", "cases", "."))).toBe(true);
    expect(isCommitted(".bd-data/eval-cases")).toBe(false);
  });
});

describe("the defaults", () => {
  test("read the committed cases and providers file from any working directory", async () => {
    const elsewhere = mkdtempSync(join(tmpdir(), "bd-eval-cwd-"));
    const before = process.cwd();
    const lines: string[] = [];
    try {
      process.chdir(elsewhere);
      // Files at the relative paths, which a cwd-relative default would read.
      mkdirSync(join(elsewhere, "evals", "cases", "assign"), { recursive: true });
      writeFileSync(join(elsewhere, "evals", "cases", "assign", "bad.json"), "not json");
      writeFileSync(join(elsewhere, "evals", "providers.json"), "not json");
      expect(await main([], { out: (l) => lines.push(l), env: {}, prompts: {} })).toBe(0);
    } finally {
      process.chdir(before);
    }
  });
});

describe("model selection (#52)", () => {
  /** A reviewer endpoint: each request takes the next verdict, and records the language asked about. */
  function reviewer(verdicts: (object | number)[]) {
    const asked: string[] = [];
    const impl = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const host = new URL(String(url)).host;
      const body = JSON.parse(String(init?.body)) as { messages: ChatMessage[] };
      if (host !== "r.test") return standInModel({}).fetch(url, init);
      asked.push((JSON.parse(body.messages[1]?.content ?? "{}") as { language: string }).language);
      const v = verdicts.shift() ?? { readable: true, problem: "none" };
      if (typeof v === "number") return new Response("no", { status: v });
      return Response.json({ choices: [{ message: { content: JSON.stringify(v) } }] });
    };
    return { fetch: impl as typeof fetch, asked };
  }
  const review = [{ name: "r", baseUrl: "https://r.test/v1", model: "m-r" }];

  test("spot-checks every zh and ja text through the tool-less review chain, counts only", async () => {
    const model = reviewer([
      { readable: true, problem: "none" }, // c1 zh
      { readable: false, problem: "unnatural" }, // c2 zh
      { readable: true, problem: "none" }, // c1 ja
      500, // c2 ja: no verdict
    ]);
    const [, summarize] = await runEval({
      prompts: { summarize: standIn.summarize },
      cases: { assign: [], summarize: [summarizeCase("c1"), summarizeCase("c2")] },
      providers: { ...providers, review },
      secret,
      providerKeyHosts: HOSTS,
      fetch: model.fetch,
    });
    expect(model.asked).toEqual(["zh", "zh", "ja", "ja"]);
    if (summarize?.status !== "ran") throw new Error("summarize did not run");
    expect(summarize.metrics.review).toEqual({
      prompt: "review-v1",
      reviewers: [{ name: "r", model: "m-r" }],
      langs: [
        { lang: "zh", readable: { n: 1, of: 2 }, problems: { unnatural: 1 }, unanswered: 0 },
        { lang: "zh-Hant", readable: { n: 0, of: 0 }, problems: {}, unanswered: 0 },
        { lang: "ja", readable: { n: 1, of: 1 }, problems: {}, unanswered: 1 },
      ],
    });
    const text = report({ tasks: [summarize] });
    expect(text).toContain(
      "spot-check (`review-v1`, tool-less, by r `m-r`): zh 1/2 (50%) readable (`unnatural` 1); ja 1/1 (100%) readable, 1 with no verdict",
    );
    expect(text).not.toContain("CASE-TEXT");
    expect(text).not.toContain("OpenAI GPT-6 launch");
  });

  test("a verdict off its contract is repaired once, then counted as no verdict", async () => {
    const model = reviewer([
      { readable: true, problem: "unnatural" }, // contradicts itself
      { readable: true, problem: "none" }, // the repair
      { readable: "yes" },
      { readable: "yes" },
    ]);
    const [, summarize] = await runEval({
      prompts: { summarize: standIn.summarize },
      cases: {
        assign: [],
        summarize: [
          {
            ...summarizeCase("c1"),
            input: { ...summarizeCase("c1").input, languages: ["zh", "ja"] },
          },
        ],
      },
      providers: { ...providers, review },
      secret,
      providerKeyHosts: HOSTS,
      fetch: model.fetch,
    });
    if (summarize?.status !== "ran") throw new Error("summarize did not run");
    expect(summarize.metrics.review?.langs).toEqual([
      { lang: "zh", readable: { n: 1, of: 1 }, problems: {}, unanswered: 0 },
      { lang: "zh-Hant", readable: { n: 0, of: 0 }, problems: {}, unanswered: 0 },
      { lang: "ja", readable: { n: 0, of: 0 }, problems: {}, unanswered: 1 },
    ]);
  });

  test("evaluates each candidate alone on every task; one without its key is not evaluated", async () => {
    const model = standInModel({ "b.test": [500, 500, 500, 500] });
    const candidates = await runCandidates({
      prompts: standIn,
      cases: { assign: [assignCase("c1")], summarize: [summarizeCase("s1")] },
      providers: {
        ...providers,
        candidates: [
          { name: "a", baseUrl: "https://a.test/v1", model: "m-a", apiKeyRef: "A_KEY" },
          { name: "b", baseUrl: "https://b.test/v1", model: "m-b" },
          { name: "c", baseUrl: "https://c.test/v1", model: "m-c", apiKeyRef: "C_KEY" },
        ],
      },
      secret,
      providerKeyHosts: HOSTS,
      fetch: model.fetch,
    });
    expect(candidates.map((c) => [c.name, c.tasks.map((t) => t.status)])).toEqual([
      ["a", ["ran", "ran", "no-prompt"]],
      ["b", ["ran", "ran", "no-prompt"]],
      ["c", ["no-provider", "no-provider", "no-prompt"]],
    ]);
    const [a, b] = candidates;
    // The stand-in prompts have no attend prompt (#675).
    const ran = (c?: (typeof candidates)[number]) =>
      (c?.tasks ?? []).filter((t) => t.status !== "no-prompt");
    for (const t of ran(a)) {
      if (t.status !== "ran") throw new Error("a did not run");
      expect(t.providers).toEqual([{ name: "a", model: "m-a" }]);
      expect(t.metrics.contract).toEqual({ n: 1, of: 1 });
    }
    for (const t of ran(b)) {
      if (t.status !== "ran") throw new Error("b did not run");
      expect(t.metrics.contract).toEqual({ n: 0, of: 1 });
    }
    const text = report({ tasks: [], candidates });
    expect(text).toContain("| a | `m-a` | assign | 1/1 (100%) |");
    expect(text).toContain("| b | `m-b` | summarize | 0/1 (0%) |");
    expect(text).toContain("- b `m-b` assign unanswered: `http-500` 1");
    expect(text).toContain("- c `m-c` assign: no key (`C_KEY`). **Not evaluated.**");
  });

  test("a candidate below the floor does not fail the run", async () => {
    const lines: string[] = [];
    const dir = mkdtempSync(join(tmpdir(), "bd-eval-cand-"));
    mkdirSync(join(dir, "assign"));
    writeFileSync(
      join(dir, "assign", "c1.json"),
      JSON.stringify({ synthetic: true, input: assignCase("c1").input }),
    );
    const file = join(dir, "providers.json");
    writeFileSync(
      file,
      JSON.stringify({
        assign: [{ name: "a", baseUrl: "https://a.test/v1", model: "m-a" }],
        candidates: [{ name: "b", baseUrl: "https://b.test/v1", model: "m-b" }],
      }),
    );
    const code = await main(["--cases", dir, "--providers", file], {
      out: (l) => lines.push(l),
      env: {},
      prompts: { assign: standIn.assign },
      fetch: standInModel({ "b.test": [500, 500] }).fetch,
    });
    expect(code).toBe(0);
    expect(lines.join("\n")).toContain("#### Candidates, each alone");
  });

  test("parseProviders reads candidates, review and spacingMs, and refuses bad ones", () => {
    const p = { name: "a", baseUrl: "https://a.test/v1", model: "m-a" };
    expect(parseProviders({ assign: [p], candidates: [p], review: [p], spacingMs: 4000 })).toEqual({
      assign: [p],
      summarize: [],
      candidates: [p],
      review: [p],
      spacingMs: 4000,
    });
    expect(() => parseProviders({ candidates: [{ ...p, url: "x" }] })).toThrow(
      "providers: candidates.0 is not a provider",
    );
    expect(() => parseProviders({ review: p })).toThrow("providers: review must be an array");
    expect(() => parseProviders({ spacingMs: -1 })).toThrow("spacingMs");
    expect(() => parseProviders({ spacingMs: 1.5 })).toThrow("spacingMs");
  });

  test("the committed providers file names candidates and a review chain, keys by name only", () => {
    const file = parseProviders(JSON.parse(readFileSync("evals/providers.json", "utf8")));
    expect(file.candidates?.length).toBeGreaterThan(1);
    expect(file.review?.length).toBeGreaterThan(0);
    for (const p of [...(file.candidates ?? []), ...(file.review ?? [])])
      if (p.baseUrl !== "workers-ai://binding") expect(p.apiKeyRef).toMatch(/^[A-Z_]+$/);
  });

  test("spaced waits between two requests to one host, not across hosts", async () => {
    let clock = 0;
    const waits: number[] = [];
    const calls: string[] = [];
    const f = spaced(
      (async (u: string | URL | Request) => {
        calls.push(String(u));
        return new Response("ok");
      }) as typeof fetch,
      1000,
      async (ms) => {
        waits.push(ms);
        clock += ms;
      },
      () => clock,
    );
    await f("https://a.test/x");
    clock += 300;
    await f("https://b.test/x");
    await f("https://a.test/y");
    expect(waits).toEqual([700]);
    expect(calls).toEqual(["https://a.test/x", "https://b.test/x", "https://a.test/y"]);
  });
});

describe("bindingStandIn (#447)", () => {
  const binding = {
    name: "workers-ai",
    baseUrl: "workers-ai://binding",
    model: "@cf/openai/gpt-oss-120b",
  };
  const groq = {
    name: "groq",
    baseUrl: "https://api.groq.com/openai/v1",
    apiKeyRef: "GROQ_API_KEY",
    model: "openai/gpt-oss-120b",
  };
  const file = { assign: [binding, groq], summarize: [groq], candidates: [binding] };
  const account = "0123456789abcdef0123456789abcdef";

  test("the binding provider goes to the same model over HTTP, keyed by CF_AI_TOKEN", () => {
    const { providers, secret } = bindingStandIn(file, {
      CF_ACCOUNT_ID: account,
      CF_AI_TOKEN: "t",
    });
    expect(providers.assign[0]).toEqual({
      ...binding,
      baseUrl: `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1`,
      apiKeyRef: "CF_AI_TOKEN",
    });
    expect(providers.candidates?.[0]?.apiKeyRef).toBe("CF_AI_TOKEN");
    expect(providers.assign[1]).toEqual(groq);
    expect(secret("CF_AI_TOKEN")).toBe("t");
  });

  test("without an account id the token is not read, so the provider is left out", () => {
    const { secret } = bindingStandIn(file, {
      CF_ACCOUNT_ID: "nope",
      CF_AI_TOKEN: "t",
      GROQ_API_KEY: "g",
    });
    expect(secret("CF_AI_TOKEN")).toBeUndefined();
    expect(secret("GROQ_API_KEY")).toBe("g");
  });
});
