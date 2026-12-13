/**
 * Which model a run's assign and summarize steps use (#36, #42). The adapter
 * passes `MODEL_DRIVER`, the same variable name in every adapter
 * (`pipelineConfig`):
 *
 * - unset or empty: the provider chains from settings (ADR 0005, 0008),
 *   `assignProviders` for assign and `summarizeProviders` for summarize, each
 *   its own chain, sent the prompts in `PipelineConfig.prompts`. A task has
 *   no model when its chain is empty or when it has no prompt: its step is
 *   skipped (no call is made) and the rest of the run goes on, so compute
 *   still writes the board. The chains default to empty, so no provider is
 *   called until the owner sets one. The prompts are the shipped `PROMPTS`
 *   (`pipelineConfig`): assign (#43) and summarize (#44). The review step's
 *   verdict (#79) has its own chain, `reviewProviders`; no verdict prompt
 *   ships yet, so with chains the review step is skipped.
 * - `fake`: the deterministic fake from `@bd/judge` (#31) for every task,
 *   whatever the chains say, for local mode, verify-local and previews. Its
 *   texts are marked as fake.
 *
 * Any other value is refused when the config is read, so a typo does not
 * quietly run another model.
 *
 * Keys are never stored. A provider names the secret that holds its key
 * (`apiKeyRef`); the adapter's `secret` reads it when a run starts (an
 * environment variable locally, a Worker secret or variable on Cloudflare).
 * The key goes only into the request's authorization header: it is not in
 * a step's output, a draft or an error the chain throws. A key with a
 * control character inside it (CR, LF, NUL, ...) is refused, since an
 * invalid header value would be quoted in the fetch error.
 */
import { type Provider, QUEUE_URL, type Settings } from "@bd/contracts";
import {
  chainDriver,
  chainVerdictDriver,
  type DriverPrompts,
  fakeDriver,
  type ModelDriver,
  type ResolvedProvider,
  type VerdictDriver,
} from "@bd/judge";
import {
  isWorkersAiBinding,
  usesWorkersAiScheme,
  type WorkersAi,
  withWorkersAi,
} from "./workers-ai.ts";

export const MODEL_DRIVERS = ["fake"] as const;
export type ModelDriverName = (typeof MODEL_DRIVERS)[number];

export function parseModelDriver(value: string | undefined): ModelDriverName | null {
  if (value === undefined || value === "") return null;
  if ((MODEL_DRIVERS as readonly string[]).includes(value)) return value as ModelDriverName;
  throw new Error(`MODEL_DRIVER must be unset or one of: ${MODEL_DRIVERS.join(", ")}`);
}

/** Reads a secret by name; undefined when it is not set. */
export type SecretReader = (name: string) => string | undefined;

/**
 * A `SecretReader` over an adapter's variables: the process environment
 * locally, the Worker's `env` on Cloudflare. Only an own, non-empty string
 * counts, so a binding (D1, R2, a service) or an inherited property is never
 * read as a key.
 */
export function stringVars(vars: Readonly<Record<string, unknown>>): SecretReader {
  return (name) => {
    const value = Object.hasOwn(vars, name) ? vars[name] : undefined;
    return typeof value === "string" && value !== "" ? value : undefined;
  };
}

/** The driver each model step uses this run. Null: no model, the step is skipped. */
export interface RunModel {
  assign: ModelDriver | null;
  /** The summarize chain without its queue entry; null: no chain this run. */
  summarize: ModelDriver | null;
  /**
   * The summarize job queue (ADR 0025): set when `summarizeProviders` starts
   * with `QUEUE_URL` and the summarize prompt ships. Null or left out: no
   * queue. Whether it is on for a run (a recent valid poll) is the step's to
   * read.
   */
  summarizeQueue?: SummarizeQueue | null;
  /**
   * The assign job queue (ADR 0030, #603): set when `assignProviders` starts
   * with `QUEUE_URL` and the assign prompt ships. Null or left out: none.
   */
  assignQueue?: SummarizeQueue | null;
  /**
   * The review's verdict model (#79): `reviewProviders` with the verdict
   * prompt, or the fake. Null or left out: the review step is skipped. No
   * verdict prompt ships yet, so with chains it is null.
   */
  review?: VerdictDriver | null;
}

/** The queue entry of a chain (summarize or assign), as the step needs it. */
export interface SummarizeQueue {
  /** The entry's `name`: a queue summary's writer, never a value from the runner. */
  name: string;
  /** The task's prompt version; a job records it and the runner must match it. */
  promptVersion: string | null;
}

/** The queue entry of the assign chain (ADR 0030): the same shape. */
export type AssignQueue = SummarizeQueue;

/** A driver whose every call fails, for tests of a model that is down. */
export function noModelDriver(): ModelDriver {
  const fail = async (): Promise<never> => {
    throw new Error("no model");
  };
  return { assign: fail, summarize: fail };
}

/**
 * A chain's providers with their keys read through `secret`, trimmed. A
 * provider whose `apiKeyRef` names a secret that is not set, is empty, or
 * holds a control character after trimming is left out rather than called
 * without its key; the rest of the chain is tried.
 * A provider with no `apiKeyRef` needs no key (a local model, the bridge).
 * A provider whose key is not a provider key for its `baseUrl`'s host
 * (`PROVIDER_KEY_HOSTS`) is left out too, and its secret is never read.
 * Workers AI over the binding (`WORKERS_AI_BINDING_URL`, #447) needs no key
 * and stays only when `workersAi` says the adapter has the binding.
 */
// biome-ignore lint/suspicious/noControlCharactersInRegex: matching them is the point.
const CONTROL = /[\u0000-\u001f\u007f]/;

/**
 * Which secrets are provider keys, and the one host each may be sent to
 * (#414). The chains live in settings, which a desk editor can change, so
 * a provider names its key and its URL itself. Without this map, an
 * `apiKeyRef` of `PROBE_TOKEN` and a `baseUrl` of the editor's own server
 * would send that secret there. A key is read only when its name is here
 * (or in the owner's `BD_PROVIDER_KEYS`, `providerKeyHosts`) and the
 * provider's `baseUrl` is `https://` on exactly that host.
 */
export type ProviderKeyHosts = Readonly<Record<string, readonly string[]>>;

export const PROVIDER_KEY_HOSTS: ProviderKeyHosts = {
  CF_AI_TOKEN: ["api.cloudflare.com"],
  GROQ_API_KEY: ["api.groq.com"],
  GEMINI_API_KEY: ["generativelanguage.googleapis.com"],
  DEEPSEEK_API_KEY: ["api.deepseek.com"],
};

/** Names that are never provider keys, whatever `BD_PROVIDER_KEYS` says. */
const NEVER_KEYS = /^(PROBE_TOKEN|REPORT_TOKEN|DESK_.*|CLOUDFLARE_.*|BD_.*|MODEL_DRIVER)$/;

/**
 * The owner's extra provider keys (`BD_PROVIDER_KEYS`, a deployment variable
 * the desk cannot change): `NAME=host` pairs, comma-separated; a name may
 * repeat for more hosts. A pair that is malformed, or names one of the
 * app's own secrets, is ignored.
 */
export function parseProviderKeyHosts(value: string | undefined): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const pair of (value ?? "").split(",")) {
    // Host names are case-insensitive; URL parsing lowers them too.
    const m = /^\s*([A-Z][A-Z0-9_]*)=([A-Za-z0-9.-]+)\s*$/.exec(pair);
    if (m?.[1] && m[2] && !NEVER_KEYS.test(m[1]))
      out[m[1]] = [...(out[m[1]] ?? []), m[2].toLowerCase()];
  }
  return out;
}

/** Whether the key named `ref` may be sent to `baseUrl`. */
function keyAllowed(ref: string, baseUrl: string, extra: ProviderKeyHosts): boolean {
  if (NEVER_KEYS.test(ref)) return false;
  const hosts = [
    ...(Object.hasOwn(PROVIDER_KEY_HOSTS, ref) ? (PROVIDER_KEY_HOSTS[ref] ?? []) : []),
    ...(Object.hasOwn(extra, ref) ? (extra[ref] ?? []) : []),
  ];
  if (hosts.length === 0) return false;
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    url.username === "" &&
    url.password === "" &&
    hosts.includes(url.hostname)
  );
}

export function resolveProviders(
  providers: readonly Provider[],
  secret: SecretReader,
  providerKeyHosts: ProviderKeyHosts = {},
  workersAi = false,
): ResolvedProvider[] {
  const out: ResolvedProvider[] = [];
  for (const p of providers) {
    const base: ResolvedProvider = {
      name: p.name,
      baseUrl: p.baseUrl,
      model: p.model,
      ...(p.thinking ? { thinking: p.thinking } : {}),
    };
    // The job queue (ADR 0025, 0030) is answered by the summarize or assign
    // step itself, never by the chain; any other `queue:` URL is refused by the settings.
    if (/^queue:/i.test(p.baseUrl)) continue;
    // Workers AI over the binding (#447): kept only where the adapter has
    // the binding, and never with a key. Any other `workers-ai:` URL is
    // nothing anyone can answer.
    if (usesWorkersAiScheme(p.baseUrl)) {
      if (workersAi && p.apiKeyRef === undefined && isWorkersAiBinding(p.baseUrl)) out.push(base);
      continue;
    }
    if (p.apiKeyRef === undefined) {
      out.push(base);
      continue;
    }
    // Not read at all unless it is a provider key bound for its own host.
    if (!keyAllowed(p.apiKeyRef, p.baseUrl, providerKeyHosts)) continue;
    const apiKey = secret(p.apiKeyRef)?.trim();
    if (apiKey && !CONTROL.test(apiKey)) out.push({ ...base, apiKey });
  }
  return out;
}

/**
 * The model for one run. With chains, a task whose chain in settings is
 * empty gets null (skipped), and so does a task with no prompt in `prompts`
 * (every task while `prompts` is null). So does one whose providers all lack
 * their key: the settings ship with default chains (ADR 0023), so a chain in
 * settings no longer means someone set it up, and an installation without
 * keys runs as one without a model. Its echoes and waves wait for a later run
 * either way: assign takes every echo still without a topic, and a skipped
 * summarize leaves its waves due.
 */
export function runModel(
  name: ModelDriverName | null,
  settings: Pick<Settings, "assignProviders" | "summarizeProviders"> &
    Partial<Pick<Settings, "reviewProviders" | "modelTimeoutSeconds">>,
  secret: SecretReader,
  fetch: typeof globalThis.fetch,
  prompts: DriverPrompts | null = null,
  providerKeyHosts: ProviderKeyHosts = {},
  workersAi: WorkersAi | null = null,
): RunModel {
  if (name === "fake") {
    const fake = fakeDriver();
    return { assign: fake, summarize: fake, review: fake, summarizeQueue: null, assignQueue: null };
  }
  const usable = (providers: readonly Provider[], prompted: boolean) =>
    prompts !== null && prompted && providers.length > 0;
  const bound = workersAi !== null;
  const modelFetch = workersAi ? withWorkersAi(fetch, workersAi) : fetch;
  // Absent (tests): the chain's own default.
  const timeoutMs =
    settings.modelTimeoutSeconds === undefined ? undefined : settings.modelTimeoutSeconds * 1000;
  const options =
    timeoutMs === undefined ? { fetch: modelFetch } : { fetch: modelFetch, timeoutMs };
  const chain = (providers: readonly Provider[], prompted: boolean) => {
    if (prompts === null || !usable(providers, prompted)) return null;
    const resolved = resolveProviders(providers, secret, providerKeyHosts, bound);
    return resolved.length > 0 ? chainDriver(resolved, prompts, options) : null;
  };
  const reviewProviders = settings.reviewProviders ?? [];
  const head = settings.summarizeProviders[0];
  const summarizeQueue: SummarizeQueue | null =
    head?.baseUrl === QUEUE_URL && prompts?.summarize !== undefined
      ? { name: head.name, promptVersion: prompts.versions?.summarize ?? null }
      : null;
  const assignHead = settings.assignProviders[0];
  const assignQueue: AssignQueue | null =
    assignHead?.baseUrl === QUEUE_URL && prompts?.assign !== undefined
      ? { name: assignHead.name, promptVersion: prompts.versions?.assign ?? null }
      : null;
  return {
    summarizeQueue,
    assignQueue,
    assign: chain(settings.assignProviders, prompts?.assign !== undefined),
    summarize: chain(settings.summarizeProviders, prompts?.summarize !== undefined),
    review:
      prompts !== null && usable(reviewProviders, prompts.verdict !== undefined)
        ? chainVerdictDriver(
            resolveProviders(reviewProviders, secret, providerKeyHosts, bound),
            prompts,
            options,
          )
        : null,
  };
}
