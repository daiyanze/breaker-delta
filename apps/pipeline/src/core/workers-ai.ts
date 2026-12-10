/**
 * Workers AI through the Worker's `AI` binding (#447): no key, no account id
 * in a URL. A provider whose `baseUrl` is `WORKERS_AI_BINDING_URL` stays in
 * its chain only where the adapter passes the binding (`WorkersAi`, the
 * Cloudflare adapter's `env.AI`), and the judge's request for it is answered
 * by `binding.run` instead of HTTP (`withWorkersAi`). The core sees only this
 * interface, never a Cloudflare type (ADR 0018).
 *
 * The call stays tool-less (invariant 6): only the request's `messages` and
 * `temperature` are passed to `run`, whatever else the request holds.
 */
import { WORKERS_AI_BINDING_URL } from "@bd/contracts";

/** The part of the `AI` binding the pipeline uses. */
export interface WorkersAi {
  run(model: string, inputs: WorkersAiInputs): Promise<unknown>;
}

export interface WorkersAiInputs {
  messages: { role: string; content: string }[];
  temperature?: number;
}

/** Whether `url` is the binding's base URL, or a path under it. */
export function isWorkersAiBinding(url: string): boolean {
  return url === WORKERS_AI_BINDING_URL || url.startsWith(`${WORKERS_AI_BINDING_URL}/`);
}

/** Whether `url` uses the binding's scheme at all (any host). */
export function usesWorkersAiScheme(url: string): boolean {
  return url.toLowerCase().startsWith("workers-ai:");
}

/**
 * The completion text of a `run` answer. Workers AI answers in more than
 * one shape depending on the model: an OpenAI chat completion (`choices`),
 * a Responses-API object (`output_text`, `output`), or `{ response }`.
 */
export function completionText(answer: unknown): string | null {
  if (typeof answer !== "object" || answer === null) return null;
  const a = answer as Record<string, unknown>;
  const choice = Array.isArray(a.choices) ? (a.choices[0] as Record<string, unknown>) : null;
  const message = choice?.message as Record<string, unknown> | undefined;
  if (typeof message?.content === "string" && message.content !== "") return message.content;
  if (typeof a.response === "string" && a.response !== "") return a.response;
  // A model asked for JSON may hand back the parsed object.
  if (typeof a.response === "object" && a.response !== null) return JSON.stringify(a.response);
  if (typeof a.output_text === "string" && a.output_text !== "") return a.output_text;
  if (Array.isArray(a.output)) {
    for (const item of a.output as Record<string, unknown>[]) {
      if (item?.type !== "message" || !Array.isArray(item.content)) continue;
      for (const part of item.content as Record<string, unknown>[]) {
        if (part?.type === "output_text" && typeof part.text === "string" && part.text !== "")
          return part.text;
      }
    }
  }
  return null;
}

/** The HTTP status a failed `run` stands for: 429 for a used-up allowance, else 502. */
function statusOf(err: unknown): number {
  const text = err instanceof Error ? err.message : String(err);
  // 4006: the daily free allocation is used up; 3040: out of capacity.
  return /\b(429|4006|3040)\b|rate.?limit|allocation|capacity/i.test(text) ? 429 : 502;
}

/**
 * A fetch that answers the binding's requests with `binding.run` and passes
 * every other request to `inner`. The answer is turned into the shape the
 * judge reads (`choices[0].message.content`, `usage`); a failed `run`
 * becomes an HTTP status, so the chain records its kind and moves on. No
 * error text is passed on: it may quote the prompt.
 */
export function withWorkersAi(inner: typeof fetch, binding: WorkersAi): typeof fetch {
  const wrapped = async (input: Request | string | URL, init?: RequestInit): Promise<Response> => {
    const url = input instanceof Request ? input.url : String(input);
    if (!isWorkersAiBinding(url)) return inner(input, init);
    let body: { model?: unknown; messages?: unknown; temperature?: unknown };
    try {
      body = JSON.parse(String(init?.body ?? ""));
    } catch {
      return new Response(null, { status: 400 });
    }
    if (typeof body.model !== "string" || !Array.isArray(body.messages))
      return new Response(null, { status: 400 });
    const inputs: WorkersAiInputs = {
      messages: (body.messages as { role?: unknown; content?: unknown }[]).map((m) => ({
        role: String(m?.role ?? "user"),
        content: String(m?.content ?? ""),
      })),
      ...(typeof body.temperature === "number" ? { temperature: body.temperature } : {}),
    };
    const signal = init?.signal ?? null;
    let answer: unknown;
    try {
      answer = await abortable(binding.run(body.model, inputs), signal);
    } catch (err) {
      if (signal?.aborted) throw err;
      return new Response(null, { status: statusOf(err) });
    }
    const content = completionText(answer);
    const usage = (answer as { usage?: unknown } | null)?.usage;
    return Response.json({
      choices: [{ message: { role: "assistant", content: content ?? "" } }],
      ...(usage !== undefined ? { usage } : {}),
    });
  };
  return wrapped as typeof fetch;
}

/** `work`, or the signal's reason once it aborts first. */
function abortable<T>(work: Promise<T>, signal: AbortSignal | null): Promise<T> {
  if (!signal) return work;
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    work.then(
      (v) => {
        signal.removeEventListener("abort", onAbort);
        resolve(v);
      },
      (e) => {
        signal.removeEventListener("abort", onAbort);
        reject(e);
      },
    );
  });
}
