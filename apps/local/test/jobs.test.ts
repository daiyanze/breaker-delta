/**
 * The job runner (ADR 0025, decision 5; #457): its configuration refuses
 * what it cannot use, it takes only a tool-less `claude` command, and one
 * poll answers each job and posts the answer or a failure code. The
 * pipeline is a stand-in `fetch` here; the jobs are made-up headlines.
 */
import { describe, expect, test } from "bun:test";
import { ChainExhaustedError, fakeSummarize, type SummarizeInput } from "@bd/judge";
import { CLAUDE_TOOLLESS } from "../bridge.ts";
import { failureCode, pollOnce, type RunnerConfig, runnerBridge, runnerConfig } from "../jobs.ts";

const J1 = `j${"1".repeat(24)}`;
const J2 = `j${"2".repeat(24)}`;
const J3 = `j${"3".repeat(24)}`;

const env = {
  BD_JOBS_URL: "https://bd-pipeline.example.workers.dev/",
  BD_JOBS_TOKEN: "fake-jobs-token-for-tests",
};

describe("runnerConfig", () => {
  test("reads the URL, token and defaults", () => {
    expect(runnerConfig(env)).toEqual({
      url: "https://bd-pipeline.example.workers.dev",
      token: "fake-jobs-token-for-tests",
      access: null,
      pollMs: 60_000,
      model: "claude-code",
    });
  });

  test("takes an Access service token only as a pair", () => {
    expect(
      runnerConfig({ ...env, BD_JOBS_ACCESS_ID: "id", BD_JOBS_ACCESS_SECRET: "s" }).access,
    ).toEqual({ id: "id", secret: "s" });
    expect(() => runnerConfig({ ...env, BD_JOBS_ACCESS_ID: "id" })).toThrow("go together");
  });

  test("refuses plain http except to this machine, and a missing token", () => {
    expect(() => runnerConfig({ ...env, BD_JOBS_URL: "http://bd.example.org" })).toThrow("https");
    expect(runnerConfig({ ...env, BD_JOBS_URL: "http://localhost:8787" }).url).toBe(
      "http://localhost:8787",
    );
    expect(() => runnerConfig({ ...env, BD_JOBS_URL: "not a url" })).toThrow("BD_JOBS_URL");
    expect(() => runnerConfig({ BD_JOBS_URL: env.BD_JOBS_URL })).toThrow("BD_JOBS_TOKEN");
  });

  test("bounds the poll interval and checks the model name", () => {
    expect(() => runnerConfig({ ...env, BD_JOBS_POLL_SECONDS: "5" })).toThrow("10 to 600");
    expect(runnerConfig({ ...env, BD_JOBS_POLL_SECONDS: "30" }).pollMs).toBe(30_000);
    expect(() => runnerConfig({ ...env, BD_JOBS_MODEL: "<b>" })).toThrow("BD_JOBS_MODEL");
  });
});

describe("runnerBridge", () => {
  const claude = JSON.stringify(CLAUDE_TOOLLESS);

  test("takes a tool-less claude command", () => {
    expect(runnerBridge({ BD_BRIDGE_COMMAND: claude }).command[0]).toBe("claude");
  });

  test("refuses a timeout too long for a job to be answered before it expires", () => {
    expect(() =>
      runnerBridge({ BD_BRIDGE_COMMAND: claude, BD_BRIDGE_TIMEOUT_SECONDS: "900" }),
    ).toThrow("at most 280");
    expect(
      runnerBridge({ BD_BRIDGE_COMMAND: claude, BD_BRIDGE_TIMEOUT_SECONDS: "280" }).timeoutMs,
    ).toBe(280_000);
  });

  test("refuses a claude command without the tool-less flags, any other CLI, and none", () => {
    expect(() => runnerBridge({ BD_BRIDGE_COMMAND: '["claude","--print"]' })).toThrow();
    expect(() => runnerBridge({ BD_BRIDGE_COMMAND: '["codex","exec"]' })).toThrow("claude command");
    expect(() => runnerBridge({})).toThrow("BD_BRIDGE_COMMAND");
  });
});

describe("failureCode", () => {
  const exhausted = (kind: string, status?: number) =>
    new ChainExhaustedError([
      { provider: "bridge", error: "x", kind, ...(status ? { status } : {}) } as never,
    ]);

  test("maps the chain's last failure to the pipeline's codes", () => {
    expect(failureCode(exhausted("schema"))).toBe("invalid");
    expect(failureCode(exhausted("not-json"))).toBe("invalid");
    expect(failureCode(exhausted("timeout"))).toBe("timeout");
    expect(failureCode(exhausted("http-5xx", 504))).toBe("timeout");
    expect(failureCode(exhausted("http-5xx", 502))).toBe("cli-exit");
    expect(failureCode(new Error("boom"))).toBe("cli-exit");
  });
});

describe("pollOnce", () => {
  const config: RunnerConfig = {
    url: "https://bd.test",
    token: "fake-jobs-token-for-tests",
    access: { id: "aid", secret: "asec" },
    pollMs: 60_000,
    model: "claude-code",
  };
  const request: SummarizeInput = {
    name: "Topic",
    echoes: [{ id: "e1", title: "A headline" }],
    languages: ["en"],
    first: true,
  };
  /** A stand-in pipeline: hands out `jobs`, records every request. */
  function pipeline(jobs: unknown[], version = "summarize-v2", postStatus = 200) {
    const seen: { url: string; method: string; headers: Headers; body: string | null }[] = [];
    const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      seen.push({
        url,
        method: init?.method ?? "GET",
        headers: new Headers(init?.headers),
        body: typeof init?.body === "string" ? init.body : null,
      });
      if ((init?.method ?? "GET") === "GET") return Response.json({ promptVersion: version, jobs });
      return Response.json({ ok: postStatus === 200 }, { status: postStatus });
    }) as typeof fetch;
    return { seen, fetchFn };
  }
  const answering = {
    summarize: async (input: SummarizeInput) => ({
      value: fakeSummarize(input),
      provider: "bridge",
      model: "claude-code",
      promptVersion: "summarize-v2",
      repaired: false,
      calls: [],
    }),
  };

  test("asks with its prompt version and both tokens, answers and posts", async () => {
    const p = pipeline([{ id: J1, task: "summarize", promptVersion: "summarize-v2", request }]);
    const lines: string[] = [];
    const result = await pollOnce({
      config,
      driver: answering,
      promptVersion: "summarize-v2",
      fetch: p.fetchFn,
      log: (l) => lines.push(l),
    });
    expect(result).toEqual({ reached: true, answered: 1, failed: 0, refused: 0 });
    expect(p.seen[0]?.url).toBe("https://bd.test/__jobs?prompt=summarize-v2");
    expect(p.seen[0]?.headers.get("authorization")).toBe("Bearer fake-jobs-token-for-tests");
    expect(p.seen[0]?.headers.get("cf-access-client-id")).toBe("aid");
    expect(p.seen[1]).toMatchObject({ url: `https://bd.test/__jobs/${J1}`, method: "POST" });
    const posted = JSON.parse(p.seen[1]?.body ?? "");
    expect(posted.model).toBe("claude-code");
    expect(posted.answer.evidenceEchoIds).toEqual(["e1"]);
    // The log holds ids and outcomes, never the request's text.
    expect(lines.join("\n")).not.toContain("headline");
  });

  test("with an assign driver it asks for assign jobs too and answers them (ADR 0030)", async () => {
    const A1 = `a${"1".repeat(24)}`;
    const assignRequest = { echoes: [{ id: "e1", title: "A headline" }], topics: [] };
    const p = pipeline([
      { id: A1, task: "assign", promptVersion: "assign-v1", request: assignRequest },
      { id: J1, task: "summarize", promptVersion: "summarize-v2", request },
    ]);
    const lines: string[] = [];
    const result = await pollOnce({
      config,
      driver: {
        ...answering,
        assign: async () => ({
          value: { assignments: [{ echoId: "e1", newTopic: { name: "A topic" } }] },
          provider: "bridge",
          model: "claude-code",
          promptVersion: "assign-v1",
          repaired: false,
          calls: [],
        }),
      },
      promptVersion: "summarize-v2",
      assignPromptVersion: "assign-v1",
      fetch: p.fetchFn,
      log: (l) => lines.push(l),
    });
    expect(result).toEqual({ reached: true, answered: 2, failed: 0, refused: 0 });
    expect(p.seen[0]?.url).toBe("https://bd.test/__jobs?prompt=summarize-v2&assign=assign-v1");
    expect(p.seen[1]?.url).toBe(`https://bd.test/__jobs/${A1}`);
    expect(JSON.parse(p.seen[1]?.body ?? "").answer.assignments).toHaveLength(1);
    expect(lines.join("\n")).not.toContain("headline");
  });

  test("without an assign driver it leaves assign jobs alone", async () => {
    const A1 = `a${"1".repeat(24)}`;
    const p = pipeline([
      { id: A1, task: "assign", promptVersion: "assign-v1", request: { echoes: [], topics: [] } },
    ]);
    const result = await pollOnce({
      config,
      driver: answering,
      promptVersion: "summarize-v2",
      assignPromptVersion: "assign-v1",
      fetch: p.fetchFn,
      log: () => {},
    });
    expect(result).toEqual({ reached: true, answered: 0, failed: 0, refused: 0 });
    expect(p.seen[0]?.url).toBe("https://bd.test/__jobs?prompt=summarize-v2");
  });

  test("a failed call posts a failure code", async () => {
    const p = pipeline([{ id: J1, task: "summarize", promptVersion: "summarize-v2", request }]);
    const result = await pollOnce({
      config,
      driver: {
        summarize: async () => {
          throw new ChainExhaustedError([
            { provider: "bridge", error: "x", kind: "timeout" } as never,
          ]);
        },
      },
      promptVersion: "summarize-v2",
      fetch: p.fetchFn,
      log: () => {},
    });
    expect(result.failed).toBe(1);
    expect(JSON.parse(p.seen[1]?.body ?? "")).toEqual({ failed: "timeout" });
  });

  test("an outdated checkout answers nothing and says so", async () => {
    const p = pipeline([], "summarize-v3");
    const lines: string[] = [];
    const result = await pollOnce({
      config,
      driver: answering,
      promptVersion: "summarize-v2",
      fetch: p.fetchFn,
      log: (l) => lines.push(l),
    });
    expect(result).toMatchObject({ reached: true, outdated: "summarize-v3", answered: 0 });
    expect(lines.join("\n")).toContain("run the same version as the pipeline");
  });

  test("a refused post is counted; a job of another version or task is skipped", async () => {
    const p = pipeline(
      [
        { id: J1, task: "summarize", promptVersion: "summarize-v2", request },
        { id: J2, task: "summarize", promptVersion: "summarize-v1", request },
        { id: J3, task: "assign", promptVersion: "summarize-v2", request },
      ],
      "summarize-v2",
      409,
    );
    const result = await pollOnce({
      config,
      driver: answering,
      promptVersion: "summarize-v2",
      fetch: p.fetchFn,
      log: () => {},
    });
    expect(result).toEqual({ reached: true, answered: 0, failed: 0, refused: 1 });
    expect(p.seen.filter((s) => s.method === "POST")).toHaveLength(1);
  });

  test("a job that would expire before a call could end is skipped", async () => {
    const p = pipeline([
      {
        id: J1,
        task: "summarize",
        promptVersion: "summarize-v2",
        expiresAt: 1_000 + 60_000,
        request,
      },
      {
        id: J2,
        task: "summarize",
        promptVersion: "summarize-v2",
        expiresAt: 1_000 + 600_000,
        request,
      },
    ]);
    const result = await pollOnce({
      config,
      driver: answering,
      promptVersion: "summarize-v2",
      callMs: 240_000,
      now: () => 1_000,
      fetch: p.fetchFn,
      log: () => {},
    });
    expect(result).toEqual({ reached: true, answered: 1, failed: 0, refused: 0, skipped: 1 });
    expect(p.seen.filter((s) => s.method === "POST").map((s) => s.url)).toEqual([
      `https://bd.test/__jobs/${J2}`,
    ]);
  });

  test("a malformed answer or malformed jobs never throw", async () => {
    const bodies = [
      null,
      { promptVersion: "summarize-v2", jobs: "nope" },
      {
        promptVersion: "summarize-v2",
        jobs: [null, { id: "../x", task: "summarize", promptVersion: "summarize-v2", request }],
      },
    ];
    for (const b of bodies) {
      const f = (async () => Response.json(b)) as unknown as typeof fetch;
      const result = await pollOnce({
        config,
        driver: answering,
        promptVersion: "summarize-v2",
        fetch: f,
        log: () => {},
      });
      expect(result.answered).toBe(0);
    }
  });

  test("a 404 or a network error is unreached, with no jobs answered", async () => {
    const notFound = (async () =>
      new Response("Not found", { status: 404 })) as unknown as typeof fetch;
    const down = (async () => {
      throw new TypeError("connect failed");
    }) as unknown as typeof fetch;
    for (const f of [notFound, down]) {
      const result = await pollOnce({
        config,
        driver: answering,
        promptVersion: "summarize-v2",
        fetch: f,
        log: () => {},
      });
      expect(result).toEqual({ reached: false, answered: 0, failed: 0, refused: 0 });
    }
  });
});
