/**
 * The summarize job queue (ADR 0025, #457): the jobs the summarize step hands
 * to the owner's machine, and the answers that come back. This file holds
 * what the step and the jobs API (#457, a later PR) share: blob keys, the
 * runner's last poll, the job rows' conditional updates, and the check an
 * answer passes before it is used.
 *
 * - **Ids only in rows.** A job row holds ids, a status and times. The
 *   request (fetched text) and the answer are blobs under
 *   `raw/<createdSlot>/jobs/<id>/`, so the raw retention removes them and
 *   no fetched text reaches a row or `run_steps` (invariant 6).
 * - **Age, not a timer.** A pending job is expired by its age, computed from
 *   `createdAt` wherever it is read; nothing has to run to expire it.
 * - **Conditional updates.** Every status change is guarded by the status it
 *   leaves, and only the writer whose update changed the row goes on, so a
 *   posted answer and a run racing on one job cannot both win.
 */
import { type SummarizeResult, SummarizeResultSchema } from "@bd/contracts";
import { type Db, type ModelJobStatus, modelJobs } from "@bd/db";
import type { ModelCall, SummarizeInput } from "@bd/judge";
import type { Blobs } from "@bd/ports";
import { and, desc, eq, inArray } from "drizzle-orm";

export type ModelJob = typeof modelJobs.$inferSelect;

/** The runner's last valid poll: when, and the prompt version it asked with. */
export const LAST_POLL_KEY = "jobs/last-poll";

export interface LastPoll {
  at: number;
  promptVersion: string | null;
  /**
   * The assign prompt version the runner asked with (ADR 0030); absent from
   * a runner that answers summarize jobs only.
   */
  assignPromptVersion?: string | null;
}

export function jobRequestKey(createdSlot: string, id: string): string {
  return `raw/${createdSlot}/jobs/${id}/request.json`;
}

/**
 * One posted answer's blob. Each post writes its own key (`answerId`), and
 * only the post whose conditional update accepts the job records its id, so
 * a losing post never replaces the accepted answer.
 */
export function jobAnswerKey(createdSlot: string, id: string, answerId: string): string {
  return `raw/${createdSlot}/jobs/${id}/answer-${answerId}.json`;
}

/** What a job asks: the summarize input the step would send a model. Fetched text. */
export type JobRequest = SummarizeInput;

/** What the runner sent back. Unchecked until the step uses it. */
export interface JobAnswer {
  answer: unknown;
  model: string;
}

/**
 * A model name the runner reported is kept only when it looks like one; the
 * runner is outside the pipeline, so anything else is recorded as `unknown`.
 */
export const REPORTED_MODEL = /^[A-Za-z0-9._:/-]{1,64}$/;

export function reportedModel(model: unknown): string {
  return typeof model === "string" && REPORTED_MODEL.test(model) ? model : "unknown";
}

export function decodeJson(bytes: Uint8Array | null): unknown {
  if (bytes === null) return null;
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

/**
 * Whether the queue is on for a run: the runner made a valid poll (one with
 * the current prompt version) within `fallbackMinutes`.
 */
export async function queueOn(
  blobs: Blobs,
  now: number,
  fallbackMinutes: number,
  promptVersion: string | null,
): Promise<boolean> {
  const poll = decodeJson(await blobs.get(LAST_POLL_KEY)) as Partial<LastPoll> | null;
  if (poll === null || typeof poll.at !== "number") return false;
  if ((poll.promptVersion ?? null) !== promptVersion) return false;
  return now - poll.at <= fallbackMinutes * 60_000 && poll.at <= now;
}

/**
 * Whether the assign queue is on for a run (ADR 0030): as `queueOn`, with the
 * assign prompt version the runner asked with. A runner that did not ask for
 * assign jobs leaves it off.
 */
export async function assignQueueOn(
  blobs: Blobs,
  now: number,
  fallbackMinutes: number,
  promptVersion: string | null,
): Promise<boolean> {
  const poll = decodeJson(await blobs.get(LAST_POLL_KEY)) as Partial<LastPoll> | null;
  if (poll === null || typeof poll.at !== "number") return false;
  if (poll.assignPromptVersion === undefined) return false;
  if (poll.assignPromptVersion !== promptVersion) return false;
  return now - poll.at <= fallbackMinutes * 60_000 && poll.at <= now;
}

export async function readRequest(blobs: Blobs, job: ModelJob): Promise<JobRequest | null> {
  const raw = decodeJson(await blobs.get(jobRequestKey(job.createdSlot, job.id)));
  if (raw === null || typeof raw !== "object") return null;
  const r = raw as Partial<JobRequest>;
  return Array.isArray(r.echoes) && Array.isArray(r.languages) ? (r as JobRequest) : null;
}

export async function readAnswer(
  blobs: Blobs,
  job: Pick<ModelJob, "createdSlot" | "id" | "answerId">,
): Promise<JobAnswer | null> {
  if (job.answerId === null) return null;
  const raw = decodeJson(await blobs.get(jobAnswerKey(job.createdSlot, job.id, job.answerId)));
  return raw !== null && typeof raw === "object" && "answer" in raw ? (raw as JobAnswer) : null;
}

/**
 * The check an answer passes before the step uses it, as the judge checks a
 * hosted answer: the strict summarize contract, and every cited echo id one
 * the job offered (invariant 2). The later validate step treats the draft
 * like any other.
 */
export function checkAnswer(
  answer: unknown,
  offered: readonly string[],
): { ok: true; value: SummarizeResult } | { ok: false } {
  const parsed = SummarizeResultSchema.safeParse(answer);
  if (!parsed.success) return { ok: false };
  const allowed = new Set(offered);
  return parsed.data.evidenceEchoIds.every((id) => allowed.has(id))
    ? { ok: true, value: parsed.data }
    : { ok: false };
}

/** The open (pending or answered) or failed job of a wave, the latest (`model_jobs_topic`). */
export async function openJob(db: Db, topicId: string): Promise<ModelJob | null> {
  const row = await db
    .select()
    .from(modelJobs)
    .where(
      and(
        eq(modelJobs.topicId, topicId),
        eq(modelJobs.task, "summarize"),
        inArray(modelJobs.status, ["pending", "answered", "failed"]),
      ),
    )
    .orderBy(desc(modelJobs.createdAt))
    .get();
  return row ?? null;
}

/** The job whose answer this slot's summarize step used, for a retried step. */
export async function usedInSlot(db: Db, topicId: string, slot: string): Promise<ModelJob | null> {
  const row = await db
    .select()
    .from(modelJobs)
    .where(
      and(
        eq(modelJobs.topicId, topicId),
        eq(modelJobs.task, "summarize"),
        eq(modelJobs.status, "used"),
        eq(modelJobs.usedSlot, slot),
      ),
    )
    .get();
  return row ?? null;
}

/**
 * Moves a job from `from` to `to`; true only for the writer whose update
 * changed the row.
 */
export async function moveJob(
  db: Db,
  id: string,
  from: ModelJobStatus,
  to: ModelJobStatus,
  extra: { usedSlot?: string } = {},
): Promise<boolean> {
  const moved = await db
    .update(modelJobs)
    .set({ status: to, ...extra })
    .where(and(eq(modelJobs.id, id), eq(modelJobs.status, from)))
    .returning({ id: modelJobs.id });
  return moved.length === 1;
}

/**
 * Makes a pending job for a wave: the request blob first, then the row. False
 * when the wave already has an open job (the unique index), and nothing is
 * left behind but an unreferenced blob, which retention removes.
 */
export async function createJob(
  db: Db,
  blobs: Blobs,
  job: {
    topicId: string;
    reason: string;
    slot: string;
    promptVersion: string | null;
    now: number;
  },
  request: JobRequest,
): Promise<boolean> {
  const id = `j${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`;
  await blobs.put(jobRequestKey(job.slot, id), JSON.stringify(request), "application/json");
  const made = await db
    .insert(modelJobs)
    .values({
      id,
      task: "summarize",
      topicId: job.topicId,
      reason: job.reason,
      createdSlot: job.slot,
      promptVersion: job.promptVersion,
      status: "pending",
      createdAt: job.now,
    })
    .onConflictDoNothing()
    .returning({ id: modelJobs.id });
  return made.length === 1;
}

/** One `model_calls` row for a job that ended (ADR 0025, decision 6). No text. */
export function jobCall(
  name: string,
  job: Pick<ModelJob, "model" | "promptVersion">,
  outcome: ModelCall["outcome"],
): ModelCall {
  return {
    provider: name,
    model: job.model ?? "unknown",
    promptVersion: job.promptVersion,
    outcome,
    fallback: false,
    usage: {},
  };
}
