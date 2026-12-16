/**
 * The eval case format (#50). One case is one JSON file under
 * `<dir>/<task>/<id>.json`, the input of one model call exactly as the
 * pipeline's step builds it (`AssignInput`, `SummarizeInput` from
 * `@bd/judge`), its origin, and, for assign, the owner's labels:
 *
 *   { "synthetic": true, "input": { ... }, "labels": { "<echo id>": "<topic id>" | "new" },
 *     "scopes": { "<echo id>": "pass" | "block" } }
 *   { "frozenFrom": "<slot>", "input": { ... } }
 *
 * An attend case (#675) is one topic's echoes (`AttendInput`) and,
 * optionally, the owner's gate answer: `"expect": "pass"` (worth forming a
 * wave) or `"hold"` (held back).
 *
 * Every case says where it came from: `synthetic: true` (written by hand,
 * no fetched text) or `frozenFrom` (made by `freeze-cases` from a stored
 * run, so it holds fetched titles, excerpts and page texts).
 *
 * A summarize echo may have `page`: the text of its page the enrich step
 * read (#45), which the step gives the model apart from the excerpt. A case
 * with a page is one written with source text (`sourceTextRead`).
 *
 * - **Only synthetic cases are committed** (`evals/cases/`, owner, #253):
 *   fetched text must never reach a session that can write code (invariant
 *   6), and a review reads the diff. `loadCases(..., { committed: true })`
 *   refuses a frozen case, and the test over `evals/cases/` runs it.
 * - **A synthetic case's strings are value-checked:** one that looks like a
 *   URL, an email or a key (`sk-...`, `ghp_...`, a JWT, `Bearer ...`) is
 *   refused. A frozen case is not: real titles hold URLs, and it stays in a
 *   git-ignored folder on the owner's machine.
 * - **Keys are strict:** a key the format does not name is refused, at any
 *   depth, so a case holds no URL field, source name or other row data.
 *
 * Errors name the file and the path, never the value.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";
import { LanguageSchema } from "../packages/contracts/src/index.ts";
import type {
  AssignInput,
  AttendInput,
  DriverEcho,
  DriverTopic,
  SummarizeInput,
} from "../packages/judge/src/index.ts";

/** The attention gate (#675) last, so a result lists the older tasks where it did. */
export const TASKS = ["assign", "summarize", "attend"] as const;
export type Task = (typeof TASKS)[number];

export interface AssignCase {
  id: string;
  /** Written by hand, with no fetched text. Exactly one of this and `frozenFrom`. */
  synthetic?: true;
  /** The slot it was frozen from, when it was. */
  frozenFrom?: string;
  input: AssignInput;
  /**
   * The owner's assignment for some of the echoes: a shortlisted topic id,
   * or `new` for a new topic. Written by hand, never by `freeze-cases`.
   */
  labels?: Record<string, string>;
  /**
   * The owner's scope for some of the echoes (#655): `pass` (in scope) or
   * `block` (plainly unrelated). Written by hand.
   */
  scopes?: Record<string, "pass" | "block">;
}

/** One topic for the attention scorer (#675). */
export interface AttendCase {
  id: string;
  synthetic?: true;
  frozenFrom?: string;
  input: AttendInput;
  /** The owner's gate answer: `pass` (should form) or `hold`. Written by hand. */
  expect?: "pass" | "hold";
}

export interface SummarizeCase {
  id: string;
  synthetic?: true;
  frozenFrom?: string;
  input: SummarizeInput;
}

export interface Cases {
  assign: AssignCase[];
  /** Left out: none (#675). */
  attend?: AttendCase[];
  summarize: SummarizeCase[];
}

export type AnyCase = AssignCase | AttendCase | SummarizeCase;

/** A case file that does not fit the format. The message names the file and the path. */
export class CaseError extends Error {
  constructor(file: string, path: string, problem: string) {
    super(`${file}: ${path || "(root)"}: ${problem}`);
    this.name = "CaseError";
  }
}

/** Where committed cases live. Synthetic only. */
export const COMMITTED_CASES = join(import.meta.dir, "..", "evals", "cases");

/**
 * Strings a synthetic case must not hold: a URL (a scheme or `www.`), an
 * email address, or a key or token shape (OpenAI-style `sk-`, Groq `gsk_`,
 * Google `AIza`, GitHub `ghp_` and kin, Slack `xox?-`, AWS `AKIA`,
 * Cloudflare `cfat_`, a JWT, a bearer header).
 */
const UNSAFE = [
  /\p{L}[\p{L}\p{N}+.-]*:\/\/|(?:^|[^\p{L}\p{N}])www\./iu,
  /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/u,
  /(?:^|[^A-Za-z0-9])(?:sk|pk|rk)-[A-Za-z0-9_-]{8,}/,
  /\b(?:gsk_|cfat_)[A-Za-z0-9_]{8,}/,
  /\bAIza[0-9A-Za-z_-]{20,}/,
  /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,})/,
  /\bxox[abprs]-[A-Za-z0-9-]{8,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/,
  /\bBearer\s+\S{8,}/i,
];

/** A case id is its file name: letters, digits, `.`, `_` and `-`. */
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

type Fail = (path: string, problem: string) => never;

function record(v: unknown, path: string, keys: readonly string[], fail: Fail) {
  if (typeof v !== "object" || v === null || Array.isArray(v)) fail(path, "must be an object");
  const o = v as Record<string, unknown>;
  for (const k of Object.keys(o)) {
    if (!keys.includes(k)) fail(path ? `${path}.${k}` : k, "is not part of the case format");
  }
  return o;
}

/** The current case's rule for strings; set per case by `parseCase`. */
let checkValues = false;

function text(v: unknown, path: string, fail: Fail): string {
  if (typeof v !== "string" || v.trim() === "") fail(path, "must be a non-empty string");
  const s = v as string;
  if (checkValues && UNSAFE.some((re) => re.test(s))) {
    fail(path, "looks like a URL, an email or a key; a synthetic case holds none");
  }
  return s;
}

function list(v: unknown, path: string, fail: Fail): unknown[] {
  if (!Array.isArray(v)) fail(path, "must be an array");
  return v as unknown[];
}

/** One echo; `page` (the page text enrich read, #45) only where `withPage`, i.e. summarize. */
function echo(v: unknown, path: string, fail: Fail, withPage = false): DriverEcho {
  const o = record(
    v,
    path,
    withPage ? ["id", "title", "summary", "page"] : ["id", "title", "summary"],
    fail,
  );
  const e: DriverEcho = {
    id: text(o.id, `${path}.id`, fail),
    title: text(o.title, `${path}.title`, fail),
  };
  if (o.summary !== undefined) e.summary = text(o.summary, `${path}.summary`, fail);
  if (o.page !== undefined) e.page = text(o.page, `${path}.page`, fail);
  return e;
}

function topic(v: unknown, path: string, fail: Fail): DriverTopic {
  const o = record(v, path, ["id", "name", "aliases"], fail);
  const t: DriverTopic = {
    id: text(o.id, `${path}.id`, fail),
    name: text(o.name, `${path}.name`, fail),
  };
  if (o.aliases !== undefined) {
    t.aliases = list(o.aliases, `${path}.aliases`, fail).map((a, i) =>
      text(a, `${path}.aliases.${i}`, fail),
    );
  }
  return t;
}

function unique(ids: readonly string[], path: string, fail: Fail) {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) fail(path, `id ${id} appears twice`);
    seen.add(id);
  }
}

/** One case of `task` from its parsed JSON; throws `CaseError`. */
export function parseCase(task: "assign", id: string, json: unknown, file?: string): AssignCase;
export function parseCase(task: "attend", id: string, json: unknown, file?: string): AttendCase;
export function parseCase(
  task: "summarize",
  id: string,
  json: unknown,
  file?: string,
): SummarizeCase;
export function parseCase(task: Task, id: string, json: unknown, file?: string): AnyCase;
export function parseCase(
  task: Task,
  id: string,
  json: unknown,
  file = `${task}/${id}.json`,
): AnyCase {
  const fail: Fail = (path, problem) => {
    throw new CaseError(file, path, problem);
  };
  if (!ID.test(id)) fail("", `case id ${JSON.stringify(id)} must match ${ID}`);
  const root = record(
    json,
    "",
    ["synthetic", "frozenFrom", "input", "labels", "scopes", "expect"],
    fail,
  );
  const synthetic = root.synthetic === true;
  if (
    synthetic === (root.frozenFrom !== undefined) ||
    (root.synthetic !== undefined && !synthetic)
  ) {
    fail("", "must have exactly one of synthetic: true or frozenFrom");
  }
  checkValues = synthetic;
  try {
    return parseBody(task, id, root, synthetic, fail);
  } finally {
    checkValues = false;
  }
}

function parseBody(
  task: Task,
  id: string,
  root: Record<string, unknown>,
  synthetic: boolean,
  fail: Fail,
): AnyCase {
  const frozenFrom = synthetic
    ? { synthetic: true as const }
    : { frozenFrom: text(root.frozenFrom, "frozenFrom", fail) };

  if (task === "assign") {
    if (root.expect !== undefined) fail("expect", "only attend cases have expect");
    if (root.input === undefined) fail("input", "is required");
    const o = record(root.input, "input", ["echoes", "topics"], fail);
    const echoes = list(o.echoes, "input.echoes", fail).map((e, i) =>
      echo(e, `input.echoes.${i}`, fail),
    );
    if (echoes.length === 0) fail("input.echoes", "must have at least one echo");
    const topics = list(o.topics, "input.topics", fail).map((t, i) =>
      topic(t, `input.topics.${i}`, fail),
    );
    unique(
      echoes.map((e) => e.id),
      "input.echoes",
      fail,
    );
    unique(
      topics.map((t) => t.id),
      "input.topics",
      fail,
    );
    const out: AssignCase = { id, ...frozenFrom, input: { echoes, topics } };
    if (root.labels !== undefined) {
      const echoIds = new Set(echoes.map((e) => e.id));
      const topicIds = new Set(topics.map((t) => t.id));
      const labels = record(root.labels, "labels", [...echoIds], fail);
      out.labels = {};
      for (const [echoId, label] of Object.entries(labels)) {
        const value = text(label, `labels.${echoId}`, fail);
        if (value !== "new" && !topicIds.has(value)) {
          fail(`labels.${echoId}`, "must be a shortlisted topic id or new");
        }
        out.labels[echoId] = value;
      }
    }
    if (root.scopes !== undefined) {
      const echoIds = new Set(echoes.map((e) => e.id));
      const scopes = record(root.scopes, "scopes", [...echoIds], fail);
      out.scopes = {};
      for (const [echoId, scope] of Object.entries(scopes)) {
        const value = text(scope, `scopes.${echoId}`, fail);
        if (value !== "pass" && value !== "block")
          fail(`scopes.${echoId}`, "must be pass or block");
        out.scopes[echoId] = value as "pass" | "block";
      }
    }
    return out;
  }

  if (root.labels !== undefined) fail("labels", "only assign cases have labels");
  if (root.scopes !== undefined) fail("scopes", "only assign cases have scopes");
  if (root.input === undefined) fail("input", "is required");

  if (task === "attend") {
    const o = record(root.input, "input", ["echoes"], fail);
    const echoes = list(o.echoes, "input.echoes", fail).map((e, i) =>
      echo(e, `input.echoes.${i}`, fail),
    );
    if (echoes.length === 0) fail("input.echoes", "must have at least one echo");
    unique(
      echoes.map((e) => e.id),
      "input.echoes",
      fail,
    );
    const out: AttendCase = { id, ...frozenFrom, input: { echoes } };
    if (root.expect !== undefined) {
      if (root.expect !== "pass" && root.expect !== "hold") fail("expect", "must be pass or hold");
      out.expect = root.expect;
    }
    return out;
  }
  if (root.expect !== undefined) fail("expect", "only attend cases have expect");
  const o = record(root.input, "input", ["name", "echoes", "languages"], fail);
  const echoes = list(o.echoes, "input.echoes", fail).map((e, i) =>
    echo(e, `input.echoes.${i}`, fail, true),
  );
  if (echoes.length === 0) fail("input.echoes", "must have at least one echo");
  unique(
    echoes.map((e) => e.id),
    "input.echoes",
    fail,
  );
  const languages = list(o.languages, "input.languages", fail).map((l, i) => {
    const parsed = LanguageSchema.safeParse(l);
    if (!parsed.success) fail(`input.languages.${i}`, `must be one of ${LanguageSchema.options}`);
    return parsed.data as SummarizeInput["languages"][number];
  });
  if (languages.length === 0) fail("input.languages", "must have at least one language");
  return {
    id,
    ...frozenFrom,
    input: { name: text(o.name, "input.name", fail), echoes, languages },
  };
}

export interface LoadOptions {
  /** The folder is committed: a case frozen from a run is refused. */
  committed?: boolean;
}

/** Every case of `task` under `dir/<task>/`, by file name. A missing folder has none. */
export function loadTaskCases(dir: string, task: "assign", options?: LoadOptions): AssignCase[];
export function loadTaskCases(dir: string, task: "attend", options?: LoadOptions): AttendCase[];
export function loadTaskCases(
  dir: string,
  task: "summarize",
  options?: LoadOptions,
): SummarizeCase[];
export function loadTaskCases(dir: string, task: Task, options: LoadOptions = {}): AnyCase[] {
  const folder = join(dir, task);
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => {
      const file = join(task, f);
      let json: unknown;
      try {
        json = JSON.parse(readFileSync(join(folder, f), "utf8"));
      } catch {
        throw new CaseError(file, "", "is not JSON");
      }
      const c = parseCase(task, basename(f, ".json"), json, file);
      if (options.committed && c.frozenFrom !== undefined) {
        throw new CaseError(
          file,
          "frozenFrom",
          "a case frozen from a run is never committed; keep it in a git-ignored folder",
        );
      }
      return c;
    });
}

/**
 * Every file under a committed folder, at any depth and of any name. Each
 * must be a case at `<task>/<id>.json`; anything else is refused, so a stray
 * or copied file cannot sit next to the cases unchecked.
 */
function checkCommittedLayout(dir: string): void {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    const file = relative(dir, join(entry.parentPath, entry.name)).split(sep).join("/");
    const [task, name, ...rest] = file.split("/");
    const isCase =
      rest.length === 0 &&
      (TASKS as readonly string[]).includes(task ?? "") &&
      name?.endsWith(".json") &&
      ID.test(basename(name, ".json")) &&
      entry.isFile();
    if (!isCase) {
      throw new CaseError(
        file,
        "",
        "is not a case: a committed folder holds only <task>/<id>.json",
      );
    }
  }
}

export function loadCases(dir: string, options: LoadOptions = {}): Cases {
  if (options.committed) checkCommittedLayout(dir);
  return {
    assign: loadTaskCases(dir, "assign", options),
    attend: loadTaskCases(dir, "attend", options),
    summarize: loadTaskCases(dir, "summarize", options),
  };
}
