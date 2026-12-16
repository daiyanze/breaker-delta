/**
 * The eval (#50): run every shipped prompt (`PROMPTS` in `@bd/judge`) over
 * its cases in `evals/cases/<task>/` through the provider chain, and score
 * the answers with the pipeline's own checks. See `evals/README.md`.
 * The attend prompt (#675) runs on the assign chain, as in the pipeline.
 *
 *   bun scripts/eval.ts [--cases evals/cases] [--providers evals/providers.json]
 *                       [--report report.md] [--json result.json] [--sha <commit>]
 *                       [--min-contract 0.5]
 *
 * `--cases` defaults to the committed, synthetic cases (CI runs those). The
 * owner can name a local, git-ignored folder of cases frozen from real runs
 * (`scripts/freeze-cases.ts`, default `.bd-data/eval-cases`); a frozen case
 * in `evals/cases/` is refused.
 *
 * Keys are read from the environment by the names in the providers file
 * (`apiKeyRef`), as the pipeline reads them (`resolveProviders`). A provider
 * whose key is not set is left out. Workers AI over the binding is measured
 * on its HTTP endpoint instead (`bindingStandIn`, #447).
 *
 * `--min-contract` is the contract floor, a ratio from 0 to 1 (default 0.5,
 * the owner's 3/6): an evaluated task whose contract rate (answers that fit
 * the contract, of its cases) is below it fails the run. It applies to every
 * task, rounded up to whole cases: at 0.5, 7 cases need 4.
 *
 * **Providers unavailable (#468).** A case every provider of the chain
 * failed for a passing reason (`http-429`, an HTTP 5xx, `timeout`,
 * `network`) says nothing about the prompt: the floor leaves it out and
 * counts the other cases. A provider whose first answer broke the contract
 * and whose repair request then failed that way counts as `schema`. When that is more than half a task's cases, the
 * task is inconclusive: not below the floor, but not measured either.
 *
 * Exit code: 0 when every shipped prompt was evaluated (or none ships), no
 * evaluated task is below the contract floor and none is inconclusive; 1
 * when a prompt has no cases or no provider with a key, so a prompt PR whose
 * eval could not run is red, or when an evaluated task is below the floor;
 * 3 when it would be 0 but any case was left out for unavailable providers
 * (the comment asks for a rerun; the workflow fails it on a PR that changes
 * a prompt or the eval's providers, and warns on any other); 2
 * on a bad case or providers file, a bad `--min-contract` value or a
 * malformed command line (an unknown option, a missing value,
 * `--min-contract -0.5`).
 *
 * Only the commit SHA, task names, counts and ratios (per-provider answer
 * counts included), prompt versions, provider and model names, failure
 * kinds, HTTP status codes, case ids and the names (never the values) of
 * unset key variables leave this script. The model's answers can quote
 * fetched text, and the report is posted on a PR that a coding session
 * reads (invariant 6), so no answer, no case text and no chain error
 * message (it may quote an answer) is printed or written.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { validateAssignments } from "../apps/pipeline/src/core/assign.ts";
import {
  type ProviderKeyHosts,
  parseProviderKeyHosts,
  resolveProviders,
  stringVars,
} from "../apps/pipeline/src/core/model.ts";
import { validateDraft } from "../apps/pipeline/src/core/validate.ts";
import {
  type AssignResult,
  type AttentionResult,
  type Provider,
  ProviderSchema,
  SettingsSchema,
  type SummarizeResult,
  WORKERS_AI_BINDING_URL,
} from "../packages/contracts/src/index.ts";
import {
  attentionScore,
  needsSecondVote,
  passesAttention,
  roundScore,
} from "../packages/core/src/index.ts";
import {
  type Attempt,
  ChainExhaustedError,
  type ChainResult,
  callChain,
  chainDriver,
  FAILURE_KINDS,
  PROMPTS,
  type Prompts,
  type ResolvedProvider,
} from "../packages/judge/src/index.ts";
import {
  type AssignCase,
  type AttendCase,
  CaseError,
  type Cases,
  COMMITTED_CASES,
  loadCases,
  type SummarizeCase,
  TASKS,
  type Task,
} from "./eval-cases.ts";
import {
  REVIEW_VERSION,
  REVIEWED_LANGS,
  type ReviewedLang,
  reviewMessages,
  validateReview,
} from "./eval-review.ts";

/** A count out of a total; the report prints both, never only a rate. */
export interface Ratio {
  n: number;
  of: number;
}

export interface Metrics {
  /** Cases whose chain returned an answer that fits the task's contract. */
  contract: Ratio;
  /**
   * assign: echoes the pipeline would place (`validateAssignments`), of the
   * echoes in all cases. summarize: answers that cite only offered echoes.
   * attend has none: its answer cites nothing.
   */
  citations?: Ratio;
  /** summarize only: answers with exactly one text per language asked for. */
  languages?: Ratio;
  /** summarize only: answers the validate step would publish (`validateDraft`). */
  publishable?: Ratio;
  /** Answers that needed the chain's one repair, of the answers. */
  repaired: Ratio;
  /** Answers from a provider other than the chain's first, of the answers. */
  fallback: Ratio;
  /**
   * assign, when cases have labels: labelled echoes placed as the owner did.
   * attend (#675), when cases have `expect`: cases the gate answered as the
   * owner did (pass or hold), at the default threshold and weights.
   */
  agreement?: Ratio;
  /**
   * assign only, when cases have scopes (#655): echoes the owner marked
   * `block` that the model answered `block` (out-of-scope recall; target at
   * least 90%).
   */
  blocked?: Ratio;
  /**
   * assign only, when cases have scopes (#655): echoes the owner marked
   * `pass` that the model answered `block` (false out-of-scope; target at
   * most 3%). Lower is better.
   */
  wronglyBlocked?: Ratio;
  /**
   * The answered cases by the provider that answered: every provider of the
   * chain, in chain order, with the ids of its cases (none for a provider
   * that answered nothing).
   */
  answeredBy: { provider: string; cases: string[] }[];
  /**
   * The cases with no answer, by why the chain's last provider failed (its
   * `failure`): case ids only, never an error message, answer or case text.
   * Only failures that occurred are present.
   */
  unanswered: Record<string, string[]>;
  /**
   * Per case with no answer, in case order: why each provider the chain
   * tried failed, in chain order.
   */
  tried: { case: string; failures: { provider: string; failure: string }[] }[];
  /** summarize only, when the providers file has a `review` chain: the zh, zh-Hant and ja spot-check (#52). */
  review?: ReviewMetrics;
}

/**
 * The Chinese and Japanese spot-check of a summarize run (#52): every zh and
 * ja text of every answer, read by the tool-less `review` chain. Counts and
 * problem kinds only, never a text.
 */
export interface ReviewMetrics {
  prompt: string;
  /** The review chain that ran, in order. */
  reviewers: { name: string; model: string }[];
  langs: {
    lang: ReviewedLang;
    /** Texts the reviewer judged readable, of the texts it judged. */
    readable: Ratio;
    /** The texts judged unreadable, by problem kind. */
    problems: Record<string, number>;
    /** Texts the review chain gave no verdict for. */
    unanswered: number;
  }[];
}

/**
 * Why one provider gave no answer, as the report shows it: `http-<status>`
 * (`http-503`) when it answered with an HTTP error status, else the
 * attempt's kind (`timeout`, `network`, `empty`, `not-json`, `schema`,
 * `other`). Never error text.
 */
export function failure(attempt: Pick<Attempt, "kind" | "status">): string {
  return attempt.status !== undefined ? `http-${attempt.status}` : attempt.kind;
}

export type TaskResult =
  | { task: Task; status: "no-prompt" }
  | { task: Task; status: "no-cases"; prompt: string }
  | { task: Task; status: "no-provider"; prompt: string; cases: number; keys: string[] }
  | {
      task: Task;
      status: "ran";
      prompt: string;
      cases: number;
      providers: { name: string; model: string }[];
      metrics: Metrics;
    };

export interface EvalResult {
  sha?: string;
  /** The contract floor the run was judged by; `DEFAULT_MIN_CONTRACT` when absent. */
  minContract?: number;
  tasks: TaskResult[];
  /** Each candidate alone, on every task (#52). The floor does not apply to them. */
  candidates?: CandidateResult[];
}

/** One candidate provider run alone, as a chain of one, on every task. */
export interface CandidateResult {
  name: string;
  model: string;
  tasks: TaskResult[];
}

/** The chain per task, as the providers file holds it (`Provider` from settings). */
export interface ProviderFile {
  assign: Provider[];
  summarize: Provider[];
  /** Model selection (#52): providers each evaluated alone on every task. */
  candidates?: Provider[];
  /** The tool-less chain that spot-checks Chinese and Japanese summaries (#52). */
  review?: Provider[];
  /** Least milliseconds between two requests to one host, to stay under free-tier rate limits. */
  spacingMs?: number;
}

export interface EvalOptions {
  prompts: Prompts;
  cases: Cases;
  providers: ProviderFile;
  /** Reads a key by its `apiKeyRef`. */
  secret: (name: string) => string | undefined;
  /**
   * Extra provider keys and their hosts, as the pipeline's `BD_PROVIDER_KEYS`
   * (#414). A key goes only to its own host, as in a run.
   */
  providerKeyHosts?: ProviderKeyHosts;
  fetch?: typeof fetch;
}

const ratio = (n: number, of: number): Ratio => ({ n, of });

/** What `ask` keeps about the cases with no answer. */
interface Misses {
  unanswered: Metrics["unanswered"];
  tried: Metrics["tried"];
}

/**
 * One case through the chain as the pipeline calls it (`chainDriver`: the
 * same contract check and repair message). Null when the chain is
 * exhausted; its error may quote an answer, so only each provider's
 * `failure` is kept, under the case id, in `misses`.
 */
async function ask<T>(
  id: string,
  misses: Misses,
  call: () => Promise<ChainResult<T>>,
): Promise<ChainResult<T> | null> {
  try {
    return await call();
  } catch (err) {
    // A provider whose first answer was invalid and whose repair request then
    // failed (a 429, a timeout) did answer: its answer broke the contract, so
    // the case says something about the prompt and is `schema`, never
    // unavailable (#475 review).
    const invalid = new Set(
      err instanceof ChainExhaustedError
        ? err.calls.filter((c) => c.outcome === "invalid").map((c) => c.provider)
        : [],
    );
    const failures =
      err instanceof ChainExhaustedError
        ? err.attempts.map((a) => ({
            provider: a.provider,
            failure: invalid.has(a.provider) && transient(failure(a)) ? "schema" : failure(a),
          }))
        : [];
    const last = failures.at(-1)?.failure ?? "other";
    misses.unanswered[last] = [...(misses.unanswered[last] ?? []), id];
    misses.tried.push({ case: id, failures });
    return null;
  }
}

/** HTTP statuses in number order, then the other kinds in `FAILURE_KINDS` order. */
function rank(f: string): number {
  const status = /^http-(\d+)$/.exec(f)?.[1];
  if (status !== undefined) return Number(status);
  const i = (FAILURE_KINDS as readonly string[]).indexOf(f);
  return 1000 + (i === -1 ? FAILURE_KINDS.length : i);
}

/** The failures in `rank` order, so a result reads the same each run. */
function ordered(unanswered: Metrics["unanswered"]): Metrics["unanswered"] {
  const out: Metrics["unanswered"] = {};
  for (const f of Object.keys(unanswered).sort((x, y) => rank(x) - rank(y)))
    out[f] = unanswered[f] ?? [];
  return out;
}

const noMisses = (): Misses => ({ unanswered: {}, tried: [] });

/** A prompt for the task a driver is not used for here. */
const unused = (): never => {
  throw new Error("not this task's prompt");
};

function chainCounts(
  answers: readonly (ChainResult<unknown> | null)[],
  ids: readonly string[],
  chain: readonly ResolvedProvider[],
  misses: Misses,
) {
  const got = answers.filter((a): a is ChainResult<unknown> => a !== null);
  const first = chain[0]?.name ?? "";
  const names = [...new Set(chain.map((p) => p.name))];
  return {
    contract: ratio(got.length, answers.length),
    repaired: ratio(got.filter((a) => a.repaired).length, got.length),
    fallback: ratio(got.filter((a) => a.provider !== first).length, got.length),
    answeredBy: names.map((provider) => ({
      provider,
      cases: ids.filter((_, i) => answers[i]?.provider === provider),
    })),
    unanswered: ordered(misses.unanswered),
    tried: misses.tried,
  };
}

/** The placement code keeps for one echo, as a label: a topic id or `new`. */
function placed(p: { topicId: string } | { newTopic: string }): string {
  return "topicId" in p ? p.topicId : "new";
}

async function evalAssign(
  cases: readonly AssignCase[],
  chain: ResolvedProvider[],
  prompt: NonNullable<Prompts["assign"]>,
  fetchImpl?: typeof fetch,
): Promise<Metrics> {
  const driver = chainDriver(
    chain,
    { assign: (i) => prompt.messages(i), summarize: unused, versions: { assign: prompt.version } },
    fetchImpl ? { fetch: fetchImpl } : {},
  );
  const answers: (ChainResult<AssignResult> | null)[] = [];
  const misses = noMisses();
  let echoes = 0;
  let kept = 0;
  let labelled = 0;
  let agreed = 0;
  let blockLabels = 0;
  let blockedRight = 0;
  let passLabels = 0;
  let blockedWrong = 0;
  // As the step sends it: the settings' categories (#655), here the defaults.
  const categories = SettingsSchema.parse({}).topicCategories;
  for (const c of cases) {
    const input = { ...c.input, categories: c.input.categories ?? categories };
    const answer = await ask(c.id, misses, () => driver.assign(input));
    answers.push(answer);
    echoes += c.input.echoes.length;
    const { placements } = answer
      ? validateAssignments(
          c.input.echoes,
          c.input.topics.map((t) => t.id),
          answer.value,
          categories,
        )
      : { placements: new Map() };
    kept += placements.size;
    for (const [echoId, label] of Object.entries(c.labels ?? {})) {
      labelled++;
      const p = placements.get(echoId);
      if (p && placed(p) === label) agreed++;
    }
    for (const [echoId, label] of Object.entries(c.scopes ?? {})) {
      const answered = placements.get(echoId)?.scope === "block";
      if (label === "block") {
        blockLabels++;
        if (answered) blockedRight++;
      } else {
        passLabels++;
        if (answered) blockedWrong++;
      }
    }
  }
  const metrics: Metrics = {
    ...chainCounts(
      answers,
      cases.map((c) => c.id),
      chain,
      misses,
    ),
    citations: ratio(kept, echoes),
  };
  if (labelled > 0) metrics.agreement = ratio(agreed, labelled);
  if (blockLabels > 0) metrics.blocked = ratio(blockedRight, blockLabels);
  if (passLabels > 0) metrics.wronglyBlocked = ratio(blockedWrong, passLabels);
  return metrics;
}

/**
 * The attention scorer (#675) over its cases, as the attend step asks it:
 * a first vote, a second within `attentionBand` of the threshold, the
 * round's score the floor of their mean, the default weights and threshold.
 */
async function evalAttend(
  cases: readonly AttendCase[],
  chain: ResolvedProvider[],
  prompt: NonNullable<Prompts["attend"]>,
  fetchImpl?: typeof fetch,
): Promise<Metrics> {
  const driver = chainDriver(
    chain,
    {
      assign: unused,
      summarize: unused,
      attend: (i) => prompt.messages(i),
      versions: { attend: prompt.version },
    },
    fetchImpl ? { fetch: fetchImpl } : {},
  );
  const settings = SettingsSchema.parse({});
  const answers: (ChainResult<AttentionResult> | null)[] = [];
  const misses = noMisses();
  let labelled = 0;
  let agreed = 0;
  for (const c of cases) {
    const attend = driver.attend;
    if (!attend) throw new Error("no attend driver");
    const first = await ask(c.id, misses, () => attend(c.input));
    answers.push(first);
    if (!first) continue;
    const votes = [attentionScore(first.value, settings.attentionWeights)];
    const [one] = votes;
    if (
      one !== undefined &&
      needsSecondVote(one, settings.attentionThreshold, settings.attentionBand)
    ) {
      // A failed second vote leaves the first alone, as in the step.
      const second = await attend(c.input).catch(() => null);
      if (second) votes.push(attentionScore(second.value, settings.attentionWeights));
    }
    if (c.expect === undefined) continue;
    labelled++;
    const pass = passesAttention(roundScore(votes), settings.attentionThreshold);
    if (pass === (c.expect === "pass")) agreed++;
  }
  const metrics: Metrics = chainCounts(
    answers,
    cases.map((c) => c.id),
    chain,
    misses,
  );
  if (labelled > 0) metrics.agreement = ratio(agreed, labelled);
  return metrics;
}

async function evalSummarize(
  cases: readonly SummarizeCase[],
  chain: ResolvedProvider[],
  prompt: NonNullable<Prompts["summarize"]>,
  fetchImpl?: typeof fetch,
  reviewChain: readonly ResolvedProvider[] = [],
): Promise<Metrics> {
  const driver = chainDriver(
    chain,
    {
      assign: unused,
      summarize: (i) => prompt.messages(i),
      versions: { summarize: prompt.version },
    },
    fetchImpl ? { fetch: fetchImpl } : {},
  );
  const answers: (ChainResult<SummarizeResult> | null)[] = [];
  const misses = noMisses();
  let cited = 0;
  let complete = 0;
  let publishable = 0;
  for (const c of cases) {
    const answer = await ask(c.id, misses, () => driver.summarize(c.input));
    answers.push(answer);
    if (!answer) continue;
    const offered = c.input.echoes.map((e) => e.id);
    const asked = [...new Set(c.input.languages)];
    const langs = answer.value.texts.map((t) => t.lang);
    if (answer.value.evidenceEchoIds.every((id) => offered.includes(id))) cited++;
    if (langs.length === asked.length && asked.every((l) => langs.includes(l))) complete++;
    // The validate step's verdict on the same draft (`validate.ts`).
    const verdict = validateDraft(
      {
        topicId: c.id,
        reason: "formed",
        offered,
        languages: asked,
        provider: answer.provider,
        model: answer.model,
        answer: answer.value,
        // As the summarize step sets it: an offered echo came with its page.
        sourceTextRead: c.input.echoes.some((e) => e.page !== undefined),
      },
      // As the validate step's `referenceText`: titles and excerpts, not pages.
      c.input.echoes.flatMap((e) => [e.title, e.summary ?? ""]).join("\n"),
    );
    if (verdict.ok) publishable++;
  }
  const counts = chainCounts(
    answers,
    cases.map((c) => c.id),
    chain,
    misses,
  );
  const n = counts.contract.n;
  const metrics: Metrics = {
    ...counts,
    citations: ratio(cited, n),
    languages: ratio(complete, n),
    publishable: ratio(publishable, n),
  };
  if (reviewChain.length > 0) metrics.review = await spotCheck(answers, reviewChain, fetchImpl);
  return metrics;
}

/**
 * The zh, zh-Hant and ja spot-check (#52): each Chinese and Japanese text of each answer
 * through the tool-less review chain, one at a time. Only verdicts are kept;
 * a chain error may quote the text, so it is dropped.
 */
async function spotCheck(
  answers: readonly (ChainResult<SummarizeResult> | null)[],
  reviewChain: readonly ResolvedProvider[],
  fetchImpl?: typeof fetch,
): Promise<ReviewMetrics> {
  const langs: ReviewMetrics["langs"] = [];
  for (const lang of REVIEWED_LANGS) {
    let judged = 0;
    let readable = 0;
    let unanswered = 0;
    const problems: Record<string, number> = {};
    for (const answer of answers) {
      for (const t of answer?.value.texts ?? []) {
        if (t.lang !== lang) continue;
        try {
          const verdict = await callChain(
            reviewChain,
            reviewMessages(lang, t.title, t.body),
            validateReview,
            {
              ...(fetchImpl ? { fetch: fetchImpl } : {}),
              promptVersion: REVIEW_VERSION,
            },
          );
          judged++;
          if (verdict.value.readable) readable++;
          else problems[verdict.value.problem] = (problems[verdict.value.problem] ?? 0) + 1;
        } catch {
          unanswered++;
        }
      }
    }
    langs.push({ lang, readable: ratio(readable, judged), problems, unanswered });
  }
  return {
    prompt: REVIEW_VERSION,
    reviewers: reviewChain.map((p) => ({ name: p.name, model: p.model })),
    langs,
  };
}

/** Evaluate every prompt in `prompts` over its cases. Cases run one at a time, in order. */
export async function runEval(options: EvalOptions): Promise<TaskResult[]> {
  const out: TaskResult[] = [];
  for (const task of TASKS) {
    const prompt = options.prompts[task];
    if (!prompt) {
      out.push({ task, status: "no-prompt" });
      continue;
    }
    const cases = options.cases[task] ?? [];
    if (cases.length === 0) {
      out.push({ task, status: "no-cases", prompt: prompt.version });
      continue;
    }
    // The attend prompt uses the assign chain, as the pipeline does (#675).
    const configured = options.providers[task === "attend" ? "assign" : task];
    const chain = resolveProviders(configured, options.secret, options.providerKeyHosts);
    if (chain.length === 0) {
      const keys = [...new Set(configured.flatMap((p) => (p.apiKeyRef ? [p.apiKeyRef] : [])))];
      out.push({ task, status: "no-provider", prompt: prompt.version, cases: cases.length, keys });
      continue;
    }
    const metrics =
      task === "assign"
        ? await evalAssign(
            options.cases.assign,
            chain,
            options.prompts.assign as NonNullable<Prompts["assign"]>,
            options.fetch,
          )
        : task === "attend"
          ? await evalAttend(
              options.cases.attend ?? [],
              chain,
              options.prompts.attend as NonNullable<Prompts["attend"]>,
              options.fetch,
            )
          : await evalSummarize(
              options.cases.summarize,
              chain,
              options.prompts.summarize as NonNullable<Prompts["summarize"]>,
              options.fetch,
              resolveProviders(
                options.providers.review ?? [],
                options.secret,
                options.providerKeyHosts,
              ),
            );
    out.push({
      task,
      status: "ran",
      prompt: prompt.version,
      cases: cases.length,
      providers: chain.map((p) => ({ name: p.name, model: p.model })),
      metrics,
    });
  }
  return out;
}

/**
 * Model selection (#52): every candidate in the providers file alone, as a
 * chain of one, on every task, with the same cases, checks and spot-check
 * as the chains. A candidate whose key is not set is reported as
 * `no-provider`, as a chain is.
 */
export async function runCandidates(options: EvalOptions): Promise<CandidateResult[]> {
  const out: CandidateResult[] = [];
  for (const candidate of options.providers.candidates ?? []) {
    const alone: ProviderFile = {
      assign: [candidate],
      summarize: [candidate],
      ...(options.providers.review ? { review: options.providers.review } : {}),
    };
    out.push({
      name: candidate.name,
      model: candidate.model,
      tasks: await runEval({ ...options, providers: alone }),
    });
  }
  return out;
}

/**
 * A fetch that waits until `ms` have passed since the last request to the
 * same host, so a run of many cases stays under a provider's per-minute limit.
 */
export function spaced(
  fetchImpl: typeof fetch,
  ms: number,
  sleep: (ms: number) => Promise<void> = (t) => new Promise((r) => setTimeout(r, t)),
  now: () => number = Date.now,
): typeof fetch {
  if (ms <= 0) return fetchImpl;
  const last = new Map<string, number>();
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const host = new URL(url).host;
    const prev = last.get(host);
    if (prev !== undefined) {
      const wait = prev + ms - now();
      if (wait > 0) await sleep(wait);
    }
    last.set(host, now());
    return fetchImpl(input, init);
  }) as typeof fetch;
}

/** Whether the result is a pass for CI: every shipped prompt was evaluated. */
export function evaluated(tasks: readonly TaskResult[]): boolean {
  return tasks.every((t) => t.status === "no-prompt" || t.status === "ran");
}

/** The contract floor when `--min-contract` is not given: the owner's 3/6. */
export const DEFAULT_MIN_CONTRACT = 0.5;

/** The fewest answers out of `of` cases whose rate is at least `min`. */
export function needed(min: number, of: number): number {
  let n = 0;
  while (n < of && n / of < min) n++;
  return n;
}

/** A failure that passes and says nothing about the prompt: rate limit, server error, timeout, network (#468). */
export function transient(failure: string): boolean {
  return /^http-(429|5\d\d|5xx)$/.test(failure) || failure === "timeout" || failure === "network";
}

/** An evaluated task's cases that every provider tried failed for a transient reason. */
export function unavailable(task: TaskResult): number {
  if (task.status !== "ran") return 0;
  return task.metrics.tried.filter(
    (c) => c.failures.length > 0 && c.failures.every((f) => transient(f.failure)),
  ).length;
}

/** An evaluated task with transient failures on more than half its cases: not measured. */
export function inconclusive(task: TaskResult): boolean {
  if (task.status !== "ran") return false;
  return unavailable(task) * 2 > task.metrics.contract.of;
}

/**
 * Whether an evaluated task's contract rate is below `min`, over the cases
 * not lost to unavailable providers. Other tasks, and inconclusive ones,
 * never are.
 */
export function belowFloor(task: TaskResult, min: number): boolean {
  if (task.status !== "ran" || inconclusive(task)) return false;
  const { n } = task.metrics.contract;
  const of = task.metrics.contract.of - unavailable(task);
  return of > 0 && n < needed(min, of);
}

/** Whether the run passes: every shipped prompt evaluated, none below the floor. */
export function passed(tasks: readonly TaskResult[], min: number): boolean {
  return evaluated(tasks) && !tasks.some((t) => belowFloor(t, min));
}

/**
 * Reads `--min-contract`: a plain decimal from 0 to 1. Null for anything
 * else (a sign, an exponent, hex, an empty value).
 */
export function parseMinContract(value: string): number | null {
  if (!/^(\d+(\.\d+)?|\.\d+)$/.test(value)) return null;
  const min = Number(value);
  return min >= 0 && min <= 1 ? min : null;
}

/** The first line of the PR comment, which the workflow finds it by. */
export const MARKER = "<!-- bd-evals -->";

function cell(r: Ratio | undefined): string {
  if (!r) return "-";
  if (r.of === 0) return "0/0";
  return `${r.n}/${r.of} (${Math.round((r.n / r.of) * 100)}%)`;
}

/**
 * Markdown for the PR comment: only what the header says leaves this script
 * (counts, prompt versions, provider and model names, failures, case ids,
 * names of unset key variables), never answers, case text or error text.
 */
export function report(result: EvalResult): string {
  const lines = [MARKER, `### Eval${result.sha ? ` for ${result.sha.slice(0, 7)}` : ""}`, ""];
  const ran = result.tasks.filter((t) => t.status === "ran");
  if (ran.length > 0) {
    lines.push(
      "| task | prompt | cases | contract | citations | languages | publishable | repaired | fallback | agreement | blocked | wrongly blocked |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    );
    for (const t of ran) {
      const m = t.metrics;
      lines.push(
        `| ${t.task} | \`${t.prompt}\` | ${t.cases} | ${cell(m.contract)} | ${cell(m.citations)} | ${cell(m.languages)} | ${cell(m.publishable)} | ${cell(m.repaired)} | ${cell(m.fallback)} | ${cell(m.agreement)} | ${cell(m.blocked)} | ${cell(m.wronglyBlocked)} |`,
      );
    }
    lines.push("");
    for (const t of ran) {
      lines.push(
        `- ${t.task} chain: ${t.providers.map((p) => `${p.name} \`${p.model}\``).join(", ")}`,
      );
    }
    const ids = (list: readonly string[]) => list.map((id) => `\`${id}\``).join(", ");
    for (const t of ran) {
      // The first provider's cases are the default and go uncounted by id.
      const by = t.metrics.answeredBy.map(({ provider, cases }, i) =>
        i === 0 || cases.length === 0
          ? `${provider} ${cases.length}`
          : `${provider} ${cases.length} (${ids(cases)})`,
      );
      lines.push(`- ${t.task} answered by: ${by.join("; ")}`);
    }
    for (const t of ran) {
      const kinds = Object.entries(t.metrics.unanswered);
      lines.push(
        kinds.length === 0
          ? `- ${t.task} unanswered: none`
          : `- ${t.task} unanswered, by why the last provider failed: ${kinds
              .map(([kind, list]) => `\`${kind}\` ${list.length} (${ids(list)})`)
              .join("; ")}`,
      );
      if (t.metrics.review) lines.push(`- ${t.task} ${spotCheckLine(t.metrics.review)}`);
      if (t.metrics.tried.length > 0) {
        lines.push(
          `- ${t.task} unanswered, why each provider failed: ${t.metrics.tried
            .map(
              (c) =>
                `\`${c.case}\` (${c.failures.map((f) => `${f.provider} \`${f.failure}\``).join(", ") || "no provider tried"})`,
            )
            .join("; ")}`,
        );
      }
    }
    lines.push("");
  }
  if (result.candidates && result.candidates.length > 0)
    lines.push(...candidateLines(result.candidates));
  const min = result.minContract ?? DEFAULT_MIN_CONTRACT;
  for (const t of result.tasks) {
    if (t.status === "ran" && inconclusive(t)) {
      lines.push(
        `- ${t.task}: providers unavailable (rate limit, server error, timeout or network) for ${unavailable(t)}/${t.metrics.contract.of} cases. **Inconclusive: run the eval again before merging a prompt or model change.**`,
      );
    }
    if (t.status === "ran" && !inconclusive(t) && unavailable(t) > 0) {
      lines.push(
        `- ${t.task}: ${unavailable(t)}/${t.metrics.contract.of} cases left out of the floor: providers unavailable (rate limit, server error, timeout or network). **Not fully measured: run the eval again before merging a prompt or model change.**`,
      );
    }
    if (belowFloor(t, min) && t.status === "ran") {
      const { n } = t.metrics.contract;
      const of = t.metrics.contract.of - unavailable(t);
      lines.push(
        `- ${t.task}: contract ${n}/${of} is below the floor of ${min} (at least ${needed(min, of)}/${of}). **Below the floor.**`,
      );
    }
    if (t.status === "no-prompt") lines.push(`- ${t.task}: no prompt ships, nothing to evaluate.`);
    if (t.status === "no-cases") {
      lines.push(
        `- ${t.task}: prompt \`${t.prompt}\` has no cases in \`evals/cases/${t.task}/\`. **Not evaluated.**`,
      );
    }
    if (t.status === "no-provider") {
      const keys =
        t.keys.length > 0
          ? `set ${t.keys.map((k) => `\`${k}\``).join(" or ")}`
          : "add a provider to `evals/providers.json`";
      lines.push(
        `- ${t.task}: prompt \`${t.prompt}\`, ${t.cases} cases, but no provider has a key (${keys} in the \`evals\` environment). **Not evaluated.**`,
      );
    }
  }
  lines.push(
    "",
    "Metrics are defined in `evals/README.md`. citations, languages and publishable count answered cases.",
  );
  return `${lines.join("\n")}\n`;
}

/** The spot-check of one summarize run, as one report line: counts and problem kinds only. */
function spotCheckLine(r: ReviewMetrics): string {
  // A language no case asked for has nothing to say.
  const per = r.langs
    .filter((l) => l.readable.of > 0 || l.unanswered > 0)
    .map((l) => {
      const problems = Object.entries(l.problems)
        .map(([kind, n]) => `\`${kind}\` ${n}`)
        .join(", ");
      return `${l.lang} ${cell(l.readable)} readable${problems ? ` (${problems})` : ""}${
        l.unanswered > 0 ? `, ${l.unanswered} with no verdict` : ""
      }`;
    });
  const by = r.reviewers.map((p) => `${p.name} \`${p.model}\``).join(", ") || "no reviewer";
  return `spot-check (\`${r.prompt}\`, tool-less, by ${by}): ${per.join("; ")}`;
}

/** The candidates section: one row per candidate and task, then each spot-check. */
function candidateLines(candidates: readonly CandidateResult[]): string[] {
  const lines = [
    "#### Candidates, each alone",
    "",
    "| candidate | model | task | contract | citations | languages | publishable | repaired | agreement | blocked | wrongly blocked | zh readable | zh-Hant readable | ja readable |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  const notes: string[] = [];
  for (const c of candidates) {
    for (const t of c.tasks) {
      if (t.status === "ran") {
        const m = t.metrics;
        const lang = (l: ReviewedLang) => cell(m.review?.langs.find((x) => x.lang === l)?.readable);
        lines.push(
          `| ${c.name} | \`${c.model}\` | ${t.task} | ${cell(m.contract)} | ${cell(m.citations)} | ${cell(m.languages)} | ${cell(m.publishable)} | ${cell(m.repaired)} | ${cell(m.agreement)} | ${cell(m.blocked)} | ${cell(m.wronglyBlocked)} | ${lang("zh")} | ${lang("zh-Hant")} | ${lang("ja")} |`,
        );
        const kinds = Object.entries(m.unanswered);
        if (kinds.length > 0)
          notes.push(
            `- ${c.name} \`${c.model}\` ${t.task} unanswered: ${kinds.map(([k, l]) => `\`${k}\` ${l.length}`).join("; ")}`,
          );
        if (m.review) notes.push(`- ${c.name} \`${c.model}\` ${t.task} ${spotCheckLine(m.review)}`);
      } else if (t.status === "no-provider") {
        notes.push(
          `- ${c.name} \`${c.model}\` ${t.task}: no key (${t.keys.map((k) => `\`${k}\``).join(", ")}). **Not evaluated.**`,
        );
      }
    }
  }
  return [...lines, "", ...notes, ""];
}

const PROVIDER_LISTS = ["candidates", "review"] as const;
/** The chains a providers file names; attend runs on assign's (#675). */
const CHAINS = ["assign", "summarize"] as const;

/** Reads the providers file; throws naming the chain and index of a bad entry. */
export function parseProviders(json: unknown): ProviderFile {
  const o = (typeof json === "object" && json !== null ? json : {}) as Record<string, unknown>;
  const out: ProviderFile = { assign: [], summarize: [] };
  for (const key of Object.keys(o)) {
    if (
      !(CHAINS as readonly string[]).includes(key) &&
      !(PROVIDER_LISTS as readonly string[]).includes(key) &&
      key !== "spacingMs"
    )
      throw new Error(`providers: ${key} is not a task`);
  }
  const list = (key: string): Provider[] => {
    const chain = o[key] ?? [];
    if (!Array.isArray(chain)) throw new Error(`providers: ${key} must be an array`);
    return chain.map((p, i) => {
      const parsed = ProviderSchema.strict().safeParse(p);
      if (!parsed.success) throw new Error(`providers: ${key}.${i} is not a provider`);
      return parsed.data;
    });
  };
  for (const chain of CHAINS) out[chain] = list(chain);
  for (const key of PROVIDER_LISTS) if (key in o) out[key] = list(key);
  if ("spacingMs" in o) {
    const ms = o.spacingMs;
    if (typeof ms !== "number" || !Number.isInteger(ms) || ms < 0 || ms > 60_000)
      throw new Error(
        "providers: spacingMs must be a whole number of milliseconds from 0 to 60000",
      );
    out.spacingMs = ms;
  }
  return out;
}

/**
 * The eval's stand-in for Workers AI over the binding (#447). A script has
 * no `AI` binding, so a provider with `WORKERS_AI_BINDING_URL` is sent to
 * the same model on Workers AI's OpenAI-compatible HTTP endpoint instead:
 * `CF_ACCOUNT_ID` names the account and `CF_AI_TOKEN` is the key. With
 * either unset the provider counts as keyless and is left out, and the
 * report names `CF_AI_TOKEN`. Every other provider is returned as it is.
 */
export function bindingStandIn(
  providers: ProviderFile,
  env: Record<string, string | undefined>,
): { providers: ProviderFile; secret: (name: string) => string | undefined } {
  const account = env.CF_ACCOUNT_ID?.trim() ?? "";
  const known = /^[0-9a-f]{32}$/i.test(account);
  const swap = (list: readonly Provider[]): Provider[] =>
    list.map((p) =>
      p.baseUrl === WORKERS_AI_BINDING_URL
        ? {
            ...p,
            baseUrl: `https://api.cloudflare.com/client/v4/accounts/${known ? account : "unset"}/ai/v1`,
            apiKeyRef: "CF_AI_TOKEN",
          }
        : p,
    );
  const out: ProviderFile = {
    ...providers,
    assign: swap(providers.assign),
    summarize: swap(providers.summarize),
  };
  for (const key of PROVIDER_LISTS) {
    const list = providers[key];
    if (list) out[key] = swap(list);
  }
  const vars = stringVars(env);
  return {
    providers: out,
    secret: (name) => (name === "CF_AI_TOKEN" && !known ? undefined : vars(name)),
  };
}

/** Whether `dir` is the committed cases folder, where a frozen case is refused. */
export function isCommitted(dir: string): boolean {
  return resolve(dir) === resolve(COMMITTED_CASES);
}

export interface Io {
  out(line: string): void;
  env: Record<string, string | undefined>;
  fetch?: typeof fetch;
  prompts?: Prompts;
}

const defaultIo: Io = { out: (line) => console.log(line), env: process.env };

/** The command's options, parsed; throws on a malformed command line. */
function parseOptions(argv: readonly string[]) {
  return parseArgs({
    args: [...argv],
    options: {
      cases: { type: "string", default: COMMITTED_CASES },
      providers: { type: "string", default: join(COMMITTED_CASES, "..", "providers.json") },
      report: { type: "string" },
      json: { type: "string" },
      sha: { type: "string" },
      "min-contract": { type: "string" },
      help: { type: "boolean" },
    },
  }).values;
}

/** Runs the command; resolves to the exit code. */
export async function main(argv: readonly string[], io: Io = defaultIo): Promise<number> {
  let values: ReturnType<typeof parseOptions>;
  try {
    values = parseOptions(argv);
  } catch {
    // A malformed command line, e.g. `--min-contract -0.5` or a missing value:
    // the same exit as a bad option value, never 1 (not evaluated).
    io.out("bad arguments: see --help");
    return 2;
  }
  if (values.help) {
    io.out(
      "usage: bun scripts/eval.ts [--cases dir] [--providers file] [--report out.md] [--json out.json] [--sha commit] [--min-contract 0.5]",
    );
    return 0;
  }
  const minContract =
    values["min-contract"] === undefined
      ? DEFAULT_MIN_CONTRACT
      : parseMinContract(values["min-contract"]);
  if (minContract === null) {
    io.out("--min-contract must be a number from 0 to 1");
    return 2;
  }
  let cases: Cases;
  let providers: ProviderFile;
  try {
    cases = loadCases(values.cases, { committed: isCommitted(values.cases) });
    providers = existsSync(values.providers)
      ? parseProviders(JSON.parse(readFileSync(values.providers, "utf8")))
      : { assign: [], summarize: [] };
  } catch (err) {
    // CaseError names the file and the path only, never a value.
    io.out(err instanceof CaseError || err instanceof Error ? err.message : String(err));
    return 2;
  }
  const fetchImpl = spaced(io.fetch ?? fetch, providers.spacingMs ?? 0);
  const standIn = bindingStandIn(providers, io.env);
  const options: EvalOptions = {
    prompts: io.prompts ?? PROMPTS,
    cases,
    providers: standIn.providers,
    secret: standIn.secret,
    providerKeyHosts: parseProviderKeyHosts(io.env.BD_PROVIDER_KEYS),
    fetch: fetchImpl,
  };
  const tasks = await runEval(options);
  const candidates = await runCandidates(options);
  const result: EvalResult = {
    ...(values.sha ? { sha: values.sha } : {}),
    minContract,
    tasks,
    ...(candidates.length > 0 ? { candidates } : {}),
  };
  const markdown = report(result);
  if (values.report) writeFileSync(values.report, markdown);
  if (values.json) writeFileSync(values.json, `${JSON.stringify(result, null, 2)}\n`);
  io.out(markdown.trimEnd());
  if (!passed(tasks, minContract)) return 1;
  return tasks.some((t) => unavailable(t) > 0) ? 3 : 0;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
