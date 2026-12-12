/**
 * The jobs API (ADR 0025, decision 4; #457): how the runner on the owner's
 * machine (`bun run jobs`) asks for summarize jobs and sends answers back.
 * On the pipeline, the only writer (invariant 7), behind `BD_JOBS_TOKEN`:
 * with no token configured, or a wrong one, every route here is a 404, as
 * `/__report` is. On production the Worker's URL is also behind Cloudflare
 * Access (ADR 0019); the runner sends an Access service token too.
 *
 * - `GET /__jobs?prompt=<version>`: the pending, unexpired jobs of that
 *   prompt version, oldest first, at most `JOBS_PER_POLL`, each with its
 *   request (fetched text: it leaves only to a holder of the token) and
 *   `expiresAt`, after which an answer is refused. A job stays pending, and
 *   so in every poll, until it is answered: a runner works through one
 *   poll's jobs before it polls again, and skips a job that would expire
 *   before its call could end. The
 *   poll is recorded (`LAST_POLL_KEY`) only when the version is the
 *   pipeline's current one, so a runner on an old checkout does not keep
 *   the queue on.
 * - `POST /__jobs/<id>`: `{ answer, model }` or `{ failed: <code> }`, at
 *   most `MAX_POST_BYTES`. The answer blob is written first, under its own
 *   key (`answerId`), then the conditional update accepts it; a job no
 *   longer pending or past its age answers 409, and its blob is never
 *   named by the row. Nothing posted is trusted until the summarize step
 *   checks it (`checkAnswer`).
 *
 * Assign jobs (ADR 0030, #603) come through the same routes: a runner that
 * also answers them adds `&assign=<assign prompt version>` to its poll, and
 * the poll then records that version too and hands out pending assign jobs
 * of it, from `assign_jobs`, with the summarize jobs, oldest first. Their ids
 * start with `a`, so a post finds its table from the id.
 *
 * Responses and errors hold ids, codes and counts only, never the posted
 * text (invariant 6).
 */
import type { Settings } from "@bd/contracts";
import { assignJobs, type Db, modelJobs } from "@bd/db";
import type { Blobs } from "@bd/ports";
import { and, asc, eq, gt } from "drizzle-orm";
import { ASSIGN_JOB_ID, readAssignRequest } from "./assign-queue.ts";
import {
  jobAnswerKey,
  LAST_POLL_KEY,
  type LastPoll,
  type ModelJob,
  readRequest,
  reportedModel,
} from "./queue.ts";

/** The most jobs one poll hands out; the runner works one at a time. */
export const JOBS_PER_POLL = 10;

/** The largest posted body: a summary in a few languages fits many times over. */
export const MAX_POST_BYTES = 64 * 1024;

/** Why the runner could not answer a job (ADR 0025, decision 4). */
export const FAILURE_CODES = ["timeout", "cli-exit", "invalid"] as const;
export type FailureCode = (typeof FAILURE_CODES)[number];

/** A job id as `createJob` or `createAssignJob` makes it. */
const JOB_ID = /^j[0-9a-f]{24}$/;

export interface JobsApiDeps {
  db: Db;
  blobs: Blobs;
  now: () => number;
  /** The settings now (`queueFallbackMinutes`). */
  settings: Pick<Settings, "queueFallbackMinutes">;
  /** The summarize prompt's version; null: no summarize prompt ships. */
  promptVersion: string | null;
  /** The assign prompt's version (ADR 0030); null or left out: no assign jobs. */
  assignPromptVersion?: string | null;
}

const json = (body: unknown, status = 200) => Response.json(body, { status });
const error = (status: number, code: string) => json({ error: code }, status);

/**
 * Answers a request whose path is `/__jobs` or under it, once the token has
 * matched. Anything else here is a 404.
 */
export async function jobsApi(request: Request, deps: JobsApiDeps): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === "/__jobs" && request.method === "GET") return poll(url, deps);
  const id = url.pathname.startsWith("/__jobs/") ? url.pathname.slice("/__jobs/".length) : null;
  if (id !== null && request.method === "POST") {
    if (JOB_ID.test(id)) return post(id, request, deps);
    if (ASSIGN_JOB_ID.test(id)) return postAssign(id, request, deps);
  }
  return new Response("Not found", { status: 404 });
}

async function poll(url: URL, deps: JobsApiDeps): Promise<Response> {
  const asked = url.searchParams.get("prompt");
  const now = deps.now();
  const current = asked !== null && asked === deps.promptVersion;
  if (!current) {
    // An old checkout: no jobs, no poll recorded. The runner says so.
    return json({ promptVersion: deps.promptVersion, jobs: [] });
  }
  const assignAsked = url.searchParams.get("assign");
  const assignVersion = deps.assignPromptVersion ?? null;
  const assignCurrent =
    assignAsked !== null && assignVersion !== null && assignAsked === assignVersion;
  const poll: LastPoll = {
    at: now,
    promptVersion: deps.promptVersion,
    ...(assignCurrent ? { assignPromptVersion: assignVersion } : {}),
  };
  await deps.blobs.put(LAST_POLL_KEY, JSON.stringify(poll), "application/json");
  const cutoff = now - deps.settings.queueFallbackMinutes * 60_000;
  const fallbackMs = deps.settings.queueFallbackMinutes * 60_000;
  const rows = await deps.db
    .select()
    .from(modelJobs)
    .where(
      and(
        eq(modelJobs.status, "pending"),
        gt(modelJobs.createdAt, cutoff),
        // In the query, not after it: old-version jobs never crowd out current ones.
        eq(modelJobs.promptVersion, String(deps.promptVersion)),
      ),
    )
    .orderBy(asc(modelJobs.createdAt))
    .limit(JOBS_PER_POLL);
  const jobs: {
    id: string;
    task: string;
    promptVersion: string | null;
    expiresAt: number;
    request: unknown;
  }[] = [];
  for (const job of rows) {
    const request = await readRequest(deps.blobs, job);
    // A job whose request retention removed cannot be answered usefully.
    if (request === null) continue;
    jobs.push({
      id: job.id,
      task: job.task,
      promptVersion: job.promptVersion,
      expiresAt: job.createdAt + fallbackMs,
      request,
    });
  }
  if (assignCurrent) {
    const assignRows = await deps.db
      .select()
      .from(assignJobs)
      .where(
        and(
          eq(assignJobs.status, "pending"),
          gt(assignJobs.createdAt, cutoff),
          eq(assignJobs.promptVersion, assignVersion),
        ),
      )
      .orderBy(asc(assignJobs.createdAt))
      .limit(JOBS_PER_POLL);
    for (const job of assignRows) {
      const request = await readAssignRequest(deps.blobs, job);
      if (request === null) continue;
      jobs.push({
        id: job.id,
        task: "assign" as const,
        promptVersion: job.promptVersion,
        expiresAt: job.createdAt + fallbackMs,
        request,
      });
    }
    // Oldest first across both tasks, at most one poll's worth.
    jobs.sort((a, b) => a.expiresAt - b.expiresAt);
    jobs.splice(JOBS_PER_POLL);
  }
  return json({
    promptVersion: deps.promptVersion,
    ...(assignVersion !== null ? { assignPromptVersion: assignVersion } : {}),
    jobs,
  });
}

type Posted =
  | { kind: "answer"; answer: unknown; model: string }
  | { kind: "failed"; code: FailureCode };

function parsePosted(text: string): Posted | null {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  if (body === null || typeof body !== "object" || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  const keys = Object.keys(b).sort().join(",");
  if (keys === "answer,model" && typeof b.model === "string")
    return { kind: "answer", answer: b.answer, model: b.model };
  if (keys === "failed" && FAILURE_CODES.includes(b.failed as FailureCode))
    return { kind: "failed", code: b.failed as FailureCode };
  return null;
}

/** The body as text, or null past `MAX_POST_BYTES`, stopping as soon as it is. */
async function readCapped(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_POST_BYTES) return null;
  if (request.body === null) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_POST_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

async function post(id: string, request: Request, deps: JobsApiDeps): Promise<Response> {
  const text = await readCapped(request);
  if (text === null) return error(413, "too-large");
  const posted = parsePosted(text);
  if (posted === null) return error(400, "bad-body");
  const job: ModelJob | undefined = await deps.db
    .select()
    .from(modelJobs)
    .where(eq(modelJobs.id, id))
    .get();
  if (!job) return error(404, "no-job");
  const now = deps.now();
  const cutoff = now - deps.settings.queueFallbackMinutes * 60_000;
  if (job.status !== "pending" || job.createdAt <= cutoff) return error(409, "not-pending");
  // Only a pending, unexpired job moves; a second post or a run racing on
  // it finds nothing to update.
  const guard = and(
    eq(modelJobs.id, id),
    eq(modelJobs.status, "pending"),
    gt(modelJobs.createdAt, cutoff),
  );
  if (posted.kind === "failed") {
    const moved = await deps.db
      .update(modelJobs)
      .set({ status: "failed", answeredAt: now })
      .where(guard)
      .returning({ id: modelJobs.id });
    return moved.length === 1 ? json({ ok: true }) : error(409, "not-pending");
  }
  const answerId = crypto.randomUUID().replaceAll("-", "").slice(0, 16);
  const model = reportedModel(posted.model);
  await deps.blobs.put(
    jobAnswerKey(job.createdSlot, id, answerId),
    JSON.stringify({ answer: posted.answer, model }),
    "application/json",
  );
  const moved = await deps.db
    .update(modelJobs)
    .set({ status: "answered", answeredAt: now, model, answerId })
    .where(guard)
    .returning({ id: modelJobs.id });
  return moved.length === 1 ? json({ ok: true }) : error(409, "not-pending");
}

/** `post` for an assign job (ADR 0030): the same checks, on `assign_jobs`. */
async function postAssign(id: string, request: Request, deps: JobsApiDeps): Promise<Response> {
  const text = await readCapped(request);
  if (text === null) return error(413, "too-large");
  const posted = parsePosted(text);
  if (posted === null) return error(400, "bad-body");
  const job = await deps.db.select().from(assignJobs).where(eq(assignJobs.id, id)).get();
  if (!job) return error(404, "no-job");
  const now = deps.now();
  const cutoff = now - deps.settings.queueFallbackMinutes * 60_000;
  if (job.status !== "pending" || job.createdAt <= cutoff) return error(409, "not-pending");
  const guard = and(
    eq(assignJobs.id, id),
    eq(assignJobs.status, "pending"),
    gt(assignJobs.createdAt, cutoff),
  );
  if (posted.kind === "failed") {
    const moved = await deps.db
      .update(assignJobs)
      .set({ status: "failed", answeredAt: now })
      .where(guard)
      .returning({ id: assignJobs.id });
    return moved.length === 1 ? json({ ok: true }) : error(409, "not-pending");
  }
  const answerId = crypto.randomUUID().replaceAll("-", "").slice(0, 16);
  const model = reportedModel(posted.model);
  await deps.blobs.put(
    jobAnswerKey(job.createdSlot, id, answerId),
    JSON.stringify({ answer: posted.answer, model }),
    "application/json",
  );
  const moved = await deps.db
    .update(assignJobs)
    .set({ status: "answered", answeredAt: now, model, answerId })
    .where(guard)
    .returning({ id: assignJobs.id });
  return moved.length === 1 ? json({ ok: true }) : error(409, "not-pending");
}
