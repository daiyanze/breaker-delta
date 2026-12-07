/**
 * Workers AI over the binding (#447): which providers stay in a chain with
 * and without the binding, and how a binding answer reaches the judge.
 */
import { describe, expect, test } from "bun:test";
import { DEFAULT_ASSIGN_PROVIDERS, type Provider, WORKERS_AI_BINDING_URL } from "@bd/contracts";
import { ChainExhaustedError, callChain, type ResolvedProvider } from "@bd/judge";
import { resolveProviders, runModel } from "../src/core/model.ts";
import {
  completionText,
  type WorkersAi,
  type WorkersAiInputs,
  withWorkersAi,
} from "../src/core/workers-ai.ts";

const BINDING: Provider = {
  name: "workers-ai",
  baseUrl: WORKERS_AI_BINDING_URL,
  model: "@cf/openai/gpt-oss-120b",
};
const GROQ: Provider = {
  name: "groq",
  baseUrl: "https://api.groq.com/openai/v1",
  apiKeyRef: "GROQ_API_KEY",
  model: "openai/gpt-oss-120b",
};
const DEEPSEEK: Provider = {
  name: "deepseek",
  baseUrl: "https://api.deepseek.com",
  apiKeyRef: "DEEPSEEK_API_KEY",
  model: "deepseek-flash",
  thinking: "off",
};
const secret = (name: string) => ({ GROQ_API_KEY: "g", DEEPSEEK_API_KEY: "d" })[name];

describe("resolveProviders with the binding", () => {
  test("without the binding (local mode, the eval) the binding provider is left out", () => {
    expect(resolveProviders([BINDING, GROQ], secret).map((p) => p.name)).toEqual(["groq"]);
  });

  test("with the binding it stays, with no key", () => {
    const out = resolveProviders([BINDING, GROQ], secret, {}, true);
    expect(out[0]).toEqual({
      name: "workers-ai",
      baseUrl: WORKERS_AI_BINDING_URL,
      model: BINDING.model,
    });
  });

  test("a binding provider that names a key, or any other workers-ai: URL, is left out", () => {
    const keyed = { ...BINDING, apiKeyRef: "GROQ_API_KEY" };
    const other = { ...BINDING, baseUrl: "workers-ai://elsewhere" };
    expect(resolveProviders([keyed, other], secret, {}, true)).toEqual([]);
  });

  test("DeepSeek's key goes to api.deepseek.com, with thinking off carried over", () => {
    expect(resolveProviders([DEEPSEEK], secret)).toEqual([
      {
        name: "deepseek",
        baseUrl: DEEPSEEK.baseUrl,
        model: DEEPSEEK.model,
        thinking: "off",
        apiKey: "d",
      },
    ]);
    const elsewhere = { ...DEEPSEEK, baseUrl: "https://deepseek.example/v1" };
    expect(resolveProviders([elsewhere], secret)).toEqual([]);
  });

  test("keyless and unbound, the default assign chain resolves to nothing", () => {
    expect(resolveProviders(DEFAULT_ASSIGN_PROVIDERS, () => undefined)).toEqual([]);
  });
});

function recorder(answer: unknown | Error) {
  const calls: { model: string; inputs: WorkersAiInputs }[] = [];
  const ai: WorkersAi = {
    run: async (model, inputs) => {
      calls.push({ model, inputs });
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
  return { ai, calls };
}

const PROVIDER: ResolvedProvider = {
  name: "workers-ai",
  baseUrl: WORKERS_AI_BINDING_URL,
  model: BINDING.model,
};
const ok = (raw: unknown) => ({ ok: true as const, value: raw });
const noHttp = (async () => {
  throw new Error("no HTTP for the binding");
}) as unknown as typeof fetch;

describe("withWorkersAi", () => {
  test("the judge's request becomes one run with the model and the messages only", async () => {
    const { ai, calls } = recorder({ response: '{"n":1}', usage: { prompt_tokens: 3 } });
    const result = await callChain([PROVIDER], [{ role: "user", content: "hi" }], ok, {
      fetch: withWorkersAi(noHttp, ai),
    });
    expect(result.value).toEqual({ n: 1 });
    expect(result.calls[0]?.usage).toEqual({ promptTokens: 3 });
    expect(calls).toEqual([
      {
        model: BINDING.model,
        inputs: { messages: [{ role: "user", content: "hi" }], temperature: 0 },
      },
    ]);
  });

  test("other requests go to the inner fetch", async () => {
    const { ai, calls } = recorder({});
    const inner = (async () => new Response("inner")) as unknown as typeof fetch;
    const res = await withWorkersAi(inner, ai)("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      body: "{}",
    });
    expect(await res.text()).toBe("inner");
    expect(calls).toEqual([]);
  });

  test("a used-up allowance is a 429 and the chain moves on; other failures a 5xx", async () => {
    for (const [message, kind] of [
      ["4006: you have used up your daily free allocation", "http-429"],
      ["internal error", "http-5xx"],
    ] as const) {
      const { ai } = recorder(new Error(message));
      const err = await callChain([PROVIDER], [{ role: "user", content: "x" }], ok, {
        fetch: withWorkersAi(noHttp, ai),
      }).then(
        () => null,
        (e: unknown) => e,
      );
      if (!(err instanceof ChainExhaustedError)) throw new Error("the chain did not fail");
      expect(err.attempts[0]?.kind).toBe(kind);
      expect(err.attempts[0]?.error).not.toContain(message);
    }
  });

  test("runModel on Cloudflare calls the binding first in the default chain", async () => {
    const { ai, calls } = recorder({ response: "not json" });
    const model = runModel(
      null,
      { assignProviders: [...DEFAULT_ASSIGN_PROVIDERS], summarizeProviders: [] },
      () => undefined,
      noHttp,
      { assign: () => [{ role: "user", content: "x" }] },
      {},
      ai,
    );
    expect(model.assign).not.toBeNull();
    await model.assign?.assign({ echoes: [], topics: [] }).catch(() => {});
    expect(calls.map((c) => c.model)).toEqual([BINDING.model, BINDING.model]);
  });
});

describe("completionText", () => {
  test("reads every answer shape Workers AI uses", () => {
    expect(completionText({ choices: [{ message: { content: "a" } }] })).toBe("a");
    expect(completionText({ response: "b" })).toBe("b");
    expect(completionText({ response: { n: 1 } })).toBe('{"n":1}');
    expect(completionText({ output_text: "c" })).toBe("c");
    expect(
      completionText({
        output: [
          { type: "reasoning", content: [{ type: "reasoning_text", text: "x" }] },
          { type: "message", content: [{ type: "output_text", text: "d" }] },
        ],
      }),
    ).toBe("d");
    expect(completionText(null)).toBeNull();
    expect(completionText({ response: "" })).toBeNull();
  });
});
