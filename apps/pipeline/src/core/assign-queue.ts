/**
 * The assign job queue (ADR 0030, #603): the jobs the assign step hands to
 * the owner's machine, one per batch of echoes without a topic, and the
 * answers that come back. It follows the summarize queue (`queue.ts`, ADR
 * 0025) with these differences:
 *
 * - **Its own table**, `assign_jobs`, with no echo or topic column. Which
 *   echoes a job holds is in its request blob, which the step reads for the
 *   few open jobs.
 * - **Ids start with `a`** (`a` and 24 hex digits), so the jobs API knows
 *   the table from the id alone.
 *
 * Ids only in rows, age instead of a timer, and conditional updates, as in
 * `queue.ts`.
 */
import { assignJobs, type Db, type ModelJobStatus } from "@bd/db";
import type { DriverEcho, DriverTopic } from "@bd/judge";
import type { Blobs } from "@bd/ports";
import { and, asc, eq, inArray } from "drizzle-orm";
import { decodeJson, jobRequestKey } from "./queue.ts";

export type AssignJob = typeof assignJobs.$inferSelect;

/** What an assign job asks: the batch and its shortlist, as the step would send a model. */
export interface AssignJobRequest {
  echoes: DriverEcho[];
  topics: DriverTopic[];
  /** The categories a new topic may take (#655); absent in older jobs. */
  categories?: string[];
}

/** An assign job's id as `createAssignJob` makes it. */
export const ASSIGN_JOB_ID = /^a[0-9a-f]{24}$/;

export async function readAssignRequest(
  blobs: Blobs,
  job: Pick<AssignJob, "createdSlot" | "id">,
): Promise<AssignJobRequest | null> {
  const raw = decodeJson(await blobs.get(jobRequestKey(job.createdSlot, job.id)));
  if (raw === null || typeof raw !== "object") return null;
  const r = raw as Partial<AssignJobRequest>;
  if (!Array.isArray(r.echoes) || !Array.isArray(r.topics)) return null;
  const echoes = r.echoes.filter(
    (e): e is DriverEcho =>
      e !== null &&
      typeof e === "object" &&
      typeof e.id === "string" &&
      typeof e.title === "string",
  );
  const topics = r.topics.filter(
    (t): t is DriverTopic =>
      t !== null && typeof t === "object" && typeof t.id === "string" && typeof t.name === "string",
  );
  const categories = Array.isArray(r.categories)
    ? r.categories.filter((c): c is string => typeof c === "string")
    : [];
  return categories.length > 0 ? { echoes, topics, categories } : { echoes, topics };
}

/** The open (pending or answered) and failed jobs, oldest first (`assign_jobs_open`). */
export async function openAssignJobs(db: Db): Promise<AssignJob[]> {
  return db
    .select()
    .from(assignJobs)
    .where(inArray(assignJobs.status, ["pending", "answered", "failed"]))
    .orderBy(asc(assignJobs.createdAt), asc(assignJobs.id));
}

/** Moves a job from `from` to `to`; true only for the writer whose update changed the row. */
export async function moveAssignJob(
  db: Db,
  id: string,
  from: ModelJobStatus,
  to: ModelJobStatus,
  extra: { usedSlot?: string } = {},
): Promise<boolean> {
  const moved = await db
    .update(assignJobs)
    .set({ status: to, ...extra })
    .where(and(eq(assignJobs.id, id), eq(assignJobs.status, from)))
    .returning({ id: assignJobs.id });
  return moved.length === 1;
}

/** Makes a pending job for a batch: the request blob first, then the row. */
export async function createAssignJob(
  db: Db,
  blobs: Blobs,
  job: { slot: string; promptVersion: string | null; now: number },
  request: AssignJobRequest,
): Promise<string> {
  const id = `a${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`;
  await blobs.put(jobRequestKey(job.slot, id), JSON.stringify(request), "application/json");
  await db.insert(assignJobs).values({
    id,
    createdSlot: job.slot,
    promptVersion: job.promptVersion,
    status: "pending",
    createdAt: job.now,
  });
  return id;
}
