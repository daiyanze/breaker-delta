/**
 * The job runner (ADR 0025, decision 5; #457): `bun run jobs` on the owner's
 * machine answers the hosted pipeline's summarize jobs, and its assign jobs
 * (ADR 0030, #603), with his own agent.
 *
 * Every `BD_JOBS_POLL_SECONDS` it asks
 * `GET /__jobs?prompt=<summarize version>&assign=<assign version>` for jobs
 * of this checkout's prompt versions and answers them one at a time:
 * `@bd/judge`'s summarize or assign, with one provider, the model bridge
 * (`bridge.ts`), started here in process on 127.0.0.1. So the prompt, the
 * validation and the one retry are the same code as on Cloudflare, and the
 * agent CLI runs once per call with its tools off, in a new empty folder.
 * The answer, or a failure code, goes back with `POST /__jobs/<id>`.
 *
 * It is plain code, not an agent session, and the rules for fetched text
 * hold here (invariant 6):
 *
 * - **Claude Code only, for now.** `BD_BRIDGE_COMMAND` must be a `claude`
 *   command that passes `toollessProblem`; any other CLI is refused, since
 *   nobody watches these calls. Codex comes when its tool-less flags are
 *   checked the same way.
 * - Job requests and answers live in memory only. Nothing is written to
 *   disk here, and the log holds job ids, counts and outcome codes only.
 * - `BD_JOBS_TOKEN` and the Access token are `BD_` names, which the bridge
 *   never passes to the agent (`APP_SECRETS`). Keep them out of the
 *   repository folder and out of any coding agent's environment.
 *
 *   BD_JOBS_URL               the pipeline's origin, e.g. https://bd-pipeline.<account>.workers.dev
 *   BD_JOBS_TOKEN             the pipeline's BD_JOBS_TOKEN
 *   BD_JOBS_ACCESS_ID         a Cloudflare Access service token's client id (production)
 *   BD_JOBS_ACCESS_SECRET     and its secret; both or neither
 *   BD_JOBS_POLL_SECONDS      how often to ask (default 60, 10 to 600)
 *   BD_JOBS_MODEL             the model name reported with each answer (default claude-code)
 *   BD_BRIDGE_COMMAND         the agent CLI, as for the local bridge (docs/providers.md)
 *   BD_BRIDGE_TIMEOUT_SECONDS a call running longer is killed (default 120)
 *   BD_BRIDGE_ENV             more variable names the agent may see
 *
 *   bun run jobs              poll until stopped
 *   bun run jobs --once       one poll, then exit (0: done; 1: the pipeline was unreachable,
 *                             refused the token, or runs another prompt version; 2: bad configuration)
 */
import {
  type AssignInput,
  type ChainExhaustedError,
  chainDriver,
  driverPrompts,
  type ModelDriver,
  PROMPTS,
  type SummarizeInput,
} from "@bd/judge";
import { agentEnv, bridgeConfig, isClaudeCommand, startBridge } from "./bridge.ts";

/** Why a job could not be answered, as the pipeline takes it. */
export type FailureCode = "timeout" | "cli-exit" | "invalid";

export interface RunnerConfig {
  url: string;
  token: string;
  access: { id: string; secret: string } | null;
  pollMs: number;
  model: string;
}

/** How long one request to the pipeline may take. */
const REQUEST_MS = 30_000;

/** A job id as the pipeline makes it: `createJob` (summarize) or `createAssignJob`. */
const JOB_ID = /^[ja][0-9a-f]{24}$/;

/**
 * The longest bridge timeout the runner takes: a call and its retry must
 * fit well inside the shortest `queueFallbackMinutes` (10), or every job
 * would be skipped while the polls keep the queue on.
 */
export const MAX_CALL_SECONDS = 280;

/** A model name the pipeline keeps (its `REPORTED_MODEL`). */
const MODEL_NAME = /^[A-Za-z0-9._:/-]{1,64}$/;

/**
 * The runner's configuration from its environment. Throws, naming the
 * variable, on a value it cannot use.
 */
export function runnerConfig(env: Readonly<Record<string, string | undefined>>): RunnerConfig {
  const url = (env.BD_JOBS_URL ?? "").replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      "BD_JOBS_URL must be the pipeline's origin, e.g. https://bd-pipeline.example.workers.dev",
    );
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if (parsed.protocol !== "https:" && !(local && parsed.protocol === "http:")) {
    throw new Error(
      "BD_JOBS_URL must use https (http only for localhost): the token travels with it",
    );
  }
  if (!env.BD_JOBS_TOKEN)
    throw new Error("BD_JOBS_TOKEN must be set to the pipeline's BD_JOBS_TOKEN");
  const id = env.BD_JOBS_ACCESS_ID ?? "";
  const secret = env.BD_JOBS_ACCESS_SECRET ?? "";
  if ((id === "") !== (secret === "")) {
    throw new Error("BD_JOBS_ACCESS_ID and BD_JOBS_ACCESS_SECRET go together: set both or neither");
  }
  const raw = env.BD_JOBS_POLL_SECONDS ?? "60";
  const seconds = /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
  if (!(seconds >= 10 && seconds <= 600)) {
    throw new Error(`BD_JOBS_POLL_SECONDS must be a whole number from 10 to 600, not "${raw}"`);
  }
  const model = env.BD_JOBS_MODEL ?? "claude-code";
  if (!MODEL_NAME.test(model)) {
    throw new Error("BD_JOBS_MODEL must be letters, digits and . _ : / - (at most 64)");
  }
  return {
    url: parsed.origin,
    token: env.BD_JOBS_TOKEN,
    access: id === "" ? null : { id, secret },
    pollMs: seconds * 1000,
    model,
  };
}

/**
 * The bridge command, refused unless it is a tool-less `claude` command
 * (ADR 0025, decision 5). Returns the bridge's configuration.
 */
export function runnerBridge(env: Readonly<Record<string, string | undefined>>) {
  const config = bridgeConfig(env);
  if (config === null)
    throw new Error("BD_BRIDGE_COMMAND must be set: the agent CLI the runner calls");
  if (config.timeoutMs > MAX_CALL_SECONDS * 1000) {
    throw new Error(
      `BD_BRIDGE_TIMEOUT_SECONDS must be at most ${MAX_CALL_SECONDS} for the runner: a call and its retry must end well before a job expires`,
    );
  }
  if (!isClaudeCommand(config.command)) {
    throw new Error(
      "the runner takes only a claude command for now: it cannot check another CLI's tool-less flags (ADR 0025)",
    );
  }
  return config;
}

/** The failure code for a summarize or assign call that gave no valid answer. */
export function failureCode(err: unknown): FailureCode {
  const attempts = (err as Partial<ChainExhaustedError> | null)?.attempts;
  if (!Array.isArray(attempts) || attempts.length === 0) return "cli-exit";
  const last = attempts[attempts.length - 1];
  if (last?.kind === "not-json" || last?.kind === "schema") return "invalid";
  if (last?.kind === "timeout" || last?.status === 504) return "timeout";
  return "cli-exit";
}

interface Job {
  id: string;
  task: string;
  promptVersion: string | null;
  /** After this the pipeline refuses an answer. */
  expiresAt?: number;
  request: SummarizeInput | AssignInput;
}

export interface PollResult {
  /** False: the pipeline could not be reached or refused the token. */
  reached: boolean;
  /** The pipeline's prompt version, when it differs from this checkout's. */
  outdated?: string | null;
  answered: number;
  failed: number;
  refused: number;
  /** Jobs left alone: they would expire before a call could end. */
  skipped?: number;
}

export interface RunnerDeps {
  config: RunnerConfig;
  driver: Pick<ModelDriver, "summarize"> & Partial<Pick<ModelDriver, "assign">>;
  promptVersion: string | null;
  /** The assign prompt's version (ADR 0030); null or left out: no assign jobs asked for. */
  assignPromptVersion?: string | null;
  /** How long one call may take; a job expiring sooner is skipped. Default 0. */
  callMs?: number;
  now?: () => number;
  fetch?: typeof fetch;
  log?: (line: string) => void;
}

/** One poll: ask for jobs, answer each, post the answers. */
export async function pollOnce(deps: RunnerDeps): Promise<PollResult> {
  const { config } = deps;
  const doFetch = deps.fetch ?? fetch;
  const log = deps.log ?? ((line: string) => console.log(line));
  const headers: Record<string, string> = { authorization: `Bearer ${config.token}` };
  if (config.access) {
    headers["cf-access-client-id"] = config.access.id;
    headers["cf-access-client-secret"] = config.access.secret;
  }
  const result: PollResult = { reached: false, answered: 0, failed: 0, refused: 0 };
  let body: { promptVersion?: string | null; jobs?: Job[] };
  try {
    const res = await doFetch(
      `${config.url}/__jobs?prompt=${encodeURIComponent(deps.promptVersion ?? "")}${
        deps.assignPromptVersion && deps.driver.assign
          ? `&assign=${encodeURIComponent(deps.assignPromptVersion)}`
          : ""
      }`,
      { headers, redirect: "manual", signal: AbortSignal.timeout(REQUEST_MS) },
    );
    if (res.status !== 200) {
      log(
        `[jobs] the pipeline answered ${res.status}: check BD_JOBS_URL, BD_JOBS_TOKEN and the Access token`,
      );
      return result;
    }
    body = (await res.json()) as typeof body;
  } catch {
    log("[jobs] the pipeline could not be reached");
    return result;
  }
  if (body === null || typeof body !== "object" || !Array.isArray(body.jobs ?? [])) {
    log("[jobs] the pipeline's answer was not a job list");
    return result;
  }
  result.reached = true;
  if ((body.promptVersion ?? null) !== deps.promptVersion) {
    result.outdated = body.promptVersion ?? null;
    log(
      `[jobs] this checkout's summarize prompt is ${deps.promptVersion}, the pipeline's is ${body.promptVersion}: run the same version as the pipeline`,
    );
    return result;
  }
  const now = deps.now ?? Date.now;
  // One poll's jobs are worked through before the next poll, so no job is
  // worked twice; one that would expire before its call could end is left
  // to the pipeline's fallback.
  for (const job of body.jobs ?? []) {
    // Only well-formed jobs: the id goes into a URL and the log.
    if (job === null || typeof job !== "object" || typeof job.id !== "string") continue;
    if (!JOB_ID.test(job.id) || job.request === null || typeof job.request !== "object") continue;
    const assign = deps.driver.assign;
    const isSummarize = job.task === "summarize" && job.promptVersion === deps.promptVersion;
    const isAssign =
      job.task === "assign" &&
      assign !== undefined &&
      deps.assignPromptVersion != null &&
      job.promptVersion === deps.assignPromptVersion;
    if (!isSummarize && !isAssign) continue;
    if (typeof job.expiresAt === "number" && job.expiresAt - now() < (deps.callMs ?? 0)) {
      result.skipped = (result.skipped ?? 0) + 1;
      log(`[jobs] ${job.id}: skipped, it expires before a call could end`);
      continue;
    }
    let posted: { answer: unknown; model: string } | { failed: FailureCode };
    try {
      const answer = isAssign
        ? await (assign as ModelDriver["assign"])(job.request as AssignInput)
        : await deps.driver.summarize(job.request as SummarizeInput);
      posted = { answer: answer.value, model: config.model };
    } catch (err) {
      posted = { failed: failureCode(err) };
    }
    let status = 0;
    try {
      const res = await doFetch(`${config.url}/__jobs/${encodeURIComponent(job.id)}`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify(posted),
        redirect: "manual",
        signal: AbortSignal.timeout(REQUEST_MS),
      });
      status = res.status;
    } catch {
      status = 0;
    }
    if (status === 200 && "answer" in posted) result.answered++;
    else if (status === 200) result.failed++;
    else result.refused++;
    log(
      `[jobs] ${job.id}: ${"answer" in posted ? "answered" : posted.failed}, posted ${status || "unreachable"}`,
    );
  }
  return result;
}

async function main() {
  const env = process.env;
  const once = process.argv.includes("--once");
  let config: RunnerConfig;
  let bridgeConf: ReturnType<typeof runnerBridge>;
  try {
    // Never inside a coding agent's session: the jobs hold fetched text
    // (invariant 6). Claude Code sets CLAUDECODE in the shells it runs.
    if (env.CLAUDECODE) throw new Error("run it from your own terminal, not inside a coding agent");
    config = runnerConfig(env);
    bridgeConf = runnerBridge(env);
  } catch (err) {
    console.error(`[jobs] not starting: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
  }
  const bridge = startBridge({
    command: bridgeConf.command,
    port: 0,
    timeoutMs: bridgeConf.timeoutMs,
    env: agentEnv(env, bridgeConf.passEnv),
    log: () => {},
  });
  const prompts = driverPrompts(PROMPTS);
  const driver = chainDriver(
    [{ name: "bridge", baseUrl: `${bridge.url}/v1`, model: config.model }],
    prompts,
    { timeoutMs: bridgeConf.timeoutMs + 10_000 },
  );
  const deps: RunnerDeps = {
    config,
    driver,
    promptVersion: prompts.versions?.summarize ?? null,
    assignPromptVersion: prompts.versions?.assign ?? null,
    // The chain may ask twice (the retry), each up to the chain's timeout.
    callMs: 2 * (bridgeConf.timeoutMs + 10_000),
  };
  console.log(`[jobs] polling ${config.url} every ${config.pollMs / 1000}s`);
  const stop = async (code: number) => {
    await bridge.stop();
    process.exit(code);
  };
  process.on("SIGINT", () => void stop(0));
  process.on("SIGTERM", () => void stop(0));
  for (;;) {
    let result: PollResult = { reached: false, answered: 0, failed: 0, refused: 0 };
    try {
      result = await pollOnce(deps);
    } catch {
      console.log("[jobs] a poll failed; trying again at the next one");
    }
    if (once) await stop(result.reached && result.outdated === undefined ? 0 : 1);
    await Bun.sleep(config.pollMs);
  }
}

if (import.meta.main) await main();
