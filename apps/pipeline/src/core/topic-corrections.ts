/**
 * The desk's topic corrections (#77): merge, split, rename and reassign.
 * Each is one batch that makes the change, writes its `topic_edits` rows
 * (`docs/schema.md`) and its `desk_audit` row, so no correction goes
 * unaudited. A batch is one transaction: a refused write leaves every table
 * as it was.
 *
 * - **Merge** `from` into `into`: every echo of `from` moves to `into`, one
 *   `topic_edits` row per echo (`topic_id` the survivor, `other_topic_id`
 *   `from`); `from` keeps its row with `merged_into` and `merged_at`, so its
 *   slug redirects (the site's `topic()` query follows it). The survivor's
 *   state and dates are `mergedTopicStatus` of `@bd/core` (invariant 1):
 *   the earlier formation date of the two (owner's rule, 2026-11-20).
 *   Predictions are never edited (invariant 5): the site shows a
 *   topic's earliest prediction among its own and those of the topics merged
 *   into it. `from`'s name and aliases become the survivor's aliases.
 * - **Split** `echoIds` out of `topicId`: a new topic (an echo topic, named
 *   `name` or else after the first echo moved) takes them; one row per echo
 *   (`topic_id` the topic left in place, `other_topic_id` the new one).
 * - **Rename**: `topics.name`, the shortlist's name, never shown; the old
 *   name becomes an alias. The slug stays: it is stable once given.
 * - **Reassign** one echo to `topicId`: one row (`other_topic_id` the
 *   echo's topic before, null when it had none).
 *
 * **Recount.** After a merge, split or reassign, the compute step runs again
 * for the latest slot whose compute finished, with the settings that slot
 * was computed with (a change saved since takes effect from the next run,
 * #75), so that run's points (height, rank, counts, state) and the topics'
 * states and dates are what a run gives for the echoes as they are now,
 * every number and state from `@bd/core` (invariant 1): `nextTopicStatus`
 * from the status the correction left, which keeps the earlier `formed_at`
 * a merge wrote. The recount is a second write after the correction's
 * batch: if it fails, the correction stays saved, the action throws, and
 * the next run computes the slot after it anyway. Before that,
 * a merge drops `from`'s point of that slot: it has no echoes left and no
 * page, and its stale rank would stand beside the survivor's. Without a
 * finished run there is nothing to recount; the next run computes as usual.
 */

import type { Settings } from "@bd/contracts";
import { mergedTopicStatus } from "@bd/core";
import {
  type Db,
  deskAudit,
  echoes,
  imageHides,
  runSteps,
  settingsHistory,
  topicEdits,
  topics,
  wavePoints,
} from "@bd/db";
import type {
  Clock,
  DeskEditor,
  EchoReassign,
  TopicEditResult,
  TopicImage,
  TopicMerge,
  TopicRename,
  TopicSplit,
} from "@bd/ports";
import { and, desc, eq, lte, sql } from "drizzle-orm";
import { freeSlug, newTopicId } from "./assign.ts";
import { computeStep } from "./compute.ts";
import { parseStored, peekSettings } from "./settings.ts";

type Batch = Parameters<Db["batch"]>[0];
type Write = Batch[number];

const UNKNOWN = { kind: "unknown" } as const;
const INVALID = { kind: "invalid" } as const;

const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0;

interface LiveTopic {
  id: string;
  slug: string;
  name: string;
  state: "echo" | "up" | "flat";
  formedAt: number | null;
  wentFlatAt: number | null;
  /**
   * Set on a topic imported from before 1.0 (ADR 0029). Merge, split and
   * reassign refuse it: its echoes and state come from the import.
   */
  imported: boolean;
}

/** The topic, when it exists and was not merged away. */
async function liveTopic(db: Db, id: string): Promise<LiveTopic | null> {
  const row = await db
    .select({
      id: topics.id,
      slug: topics.slug,
      name: topics.name,
      state: topics.state,
      formedAt: topics.formedAt,
      wentFlatAt: topics.wentFlatAt,
      mergedInto: topics.mergedInto,
      importedFrom: topics.importedFrom,
    })
    .from(topics)
    .where(eq(topics.id, id))
    .get();
  if (!row || row.mergedInto !== null) return null;
  const { mergedInto: _, importedFrom, ...topic } = row;
  return { ...topic, imported: importedFrom !== null };
}

function auditRow(
  db: Db,
  editor: DeskEditor,
  action: string,
  at: number,
  detail: Record<string, unknown>,
): Write {
  return db.insert(deskAudit).values({
    editor: editor.id,
    method: editor.method,
    action,
    detail: JSON.stringify(detail),
    at,
  });
}

async function send(db: Db, writes: Write[]): Promise<void> {
  const [first, ...rest] = writes;
  if (first) await db.batch([first, ...rest]);
}

/**
 * The latest slot whose compute step finished, with the settings it was
 * computed with: the `settings_history` row in effect when the step
 * finished (the step reads the settings once, at its start; a change saved
 * while it ran would be taken for its own, a window of one step). Null
 * before any run.
 */
async function latestComputed(db: Db): Promise<{ slot: string; settings: Settings } | null> {
  const row = await db
    .select({ slot: runSteps.slot, finishedAt: runSteps.finishedAt })
    .from(runSteps)
    .where(and(eq(runSteps.step, "compute"), eq(runSteps.status, "done")))
    .orderBy(desc(runSteps.slot))
    .limit(1)
    .get();
  if (!row) return null;
  const history = await db
    .select({ json: settingsHistory.json })
    .from(settingsHistory)
    .where(lte(settingsHistory.changedAt, row.finishedAt))
    .orderBy(desc(settingsHistory.changedAt), desc(settingsHistory.id))
    .limit(1)
    .get();
  // A compute step seeds the settings before it finishes, so a row is there;
  // without one (no settings were ever stored), the defaults are in effect.
  const settings = history ? parseStored(history.json) : await peekSettings(db);
  return { slot: row.slot, settings };
}

/**
 * Runs the compute step again for the slot, with the settings it ran with.
 * `touched`: the topics the correction changed. An echo topic among them is
 * recounted even when nothing else makes it live in the slot (its last
 * recent echo moved away), so its latest point gets its new counts; it
 * stays an echo (#449, `computeStep`'s `topics`).
 */
async function recount(
  db: Db,
  run: { slot: string; settings: Settings },
  clock: Clock,
  touched: readonly string[],
): Promise<void> {
  await computeStep({ settings: run.settings, topics: touched }).run({
    slot: run.slot,
    db,
    now: () => clock.now(),
    outputs: new Map(),
  });
}

export function createTopicCorrections(db: Db, clock: Clock) {
  return {
    async mergeTopics(editor: DeskEditor, change: TopicMerge): Promise<TopicEditResult> {
      if (!isId(change?.from) || !isId(change?.into)) return INVALID;
      if (change.from === change.into) return INVALID;
      const [from, into] = await Promise.all([
        liveTopic(db, change.from),
        liveTopic(db, change.into),
      ]);
      if (!from || !into) return UNKNOWN;
      if (from.imported || into.imported) return INVALID;
      const at = clock.now();
      const run = await latestComputed(db);
      const status = mergedTopicStatus(into, from);
      const moved = await db
        .select({ id: echoes.id })
        .from(echoes)
        .where(eq(echoes.topicId, from.id));
      const writes: Write[] = [
        // One row per echo moved; one with no echo when it held none, so the
        // merge itself is in the trail.
        db.run(sql`INSERT INTO topic_edits (kind, topic_id, other_topic_id, echo_id, detail, editor, at)
          SELECT 'merge', ${into.id}, ${from.id}, id, NULL, ${editor.id}, ${at}
          FROM echoes WHERE topic_id = ${from.id}
          UNION ALL
          SELECT 'merge', ${into.id}, ${from.id}, NULL, NULL, ${editor.id}, ${at}
          WHERE NOT EXISTS (SELECT 1 FROM echoes WHERE topic_id = ${from.id})`),
        db.update(echoes).set({ topicId: into.id }).where(eq(echoes.topicId, from.id)),
        db.update(topics).set({ mergedInto: into.id, mergedAt: at }).where(eq(topics.id, from.id)),
        db.update(topics).set(status).where(eq(topics.id, into.id)),
        db.run(sql`INSERT INTO topic_aliases (topic_id, alias, created_at)
          SELECT ${into.id}, alias, ${at} FROM (
            SELECT ${from.name} AS alias
            UNION SELECT alias FROM topic_aliases WHERE topic_id = ${from.id})
          WHERE alias <> ${into.name}
          ON CONFLICT (topic_id, alias) DO NOTHING`),
        auditRow(db, editor, "topic_merge", at, {
          from: from.id,
          into: into.id,
          echoes: moved.length,
        }),
      ];
      if (run !== null) {
        writes.push(
          db
            .delete(wavePoints)
            .where(and(eq(wavePoints.slot, run.slot), eq(wavePoints.topicId, from.id))),
        );
      }
      await send(db, writes);
      if (run !== null) await recount(db, run, clock, [into.id]);
      return { kind: "ok", topicId: into.id, slug: into.slug };
    },

    async splitTopic(editor: DeskEditor, change: TopicSplit): Promise<TopicEditResult> {
      if (!isId(change?.topicId) || !Array.isArray(change.echoIds)) return INVALID;
      const ids = [...new Set(change.echoIds)];
      if (ids.length === 0 || !ids.every(isId)) return INVALID;
      if (change.name !== undefined && typeof change.name !== "string") return INVALID;
      const topic = await liveTopic(db, change.topicId);
      if (!topic) return UNKNOWN;
      if (topic.imported) return INVALID;
      const held = await db
        .select({ id: echoes.id, title: echoes.title, seen: echoes.firstSeenAt })
        .from(echoes)
        .where(eq(echoes.topicId, topic.id))
        .orderBy(echoes.firstSeenAt, echoes.id);
      const out = held.filter((e) => ids.includes(e.id));
      // Every echo named must be the topic's, and one must stay.
      if (out.length !== ids.length || out.length === held.length) return INVALID;
      const name = change.name?.trim() || out[0]?.title.trim() || topic.name;
      const at = clock.now();
      const id = newTopicId();
      const slug = await freeSlug(db, name, id, new Set());
      const run = await latestComputed(db);
      const list = JSON.stringify(ids);
      await send(db, [
        db.insert(topics).values({ id, slug, name, state: "echo", createdAt: at }),
        db.run(sql`INSERT INTO topic_edits (kind, topic_id, other_topic_id, echo_id, detail, editor, at)
          SELECT 'split', ${topic.id}, ${id}, value, NULL, ${editor.id}, ${at}
          FROM json_each(${list})`),
        db.run(sql`UPDATE echoes SET topic_id = ${id}
          WHERE topic_id = ${topic.id} AND id IN (SELECT value FROM json_each(${list}))`),
        auditRow(db, editor, "topic_split", at, { topicId: topic.id, into: id, echoes: ids }),
      ]);
      if (run !== null) await recount(db, run, clock, [topic.id, id]);
      return { kind: "ok", topicId: id, slug };
    },

    async renameTopic(editor: DeskEditor, change: TopicRename): Promise<TopicEditResult> {
      if (!isId(change?.topicId) || typeof change.name !== "string") return INVALID;
      const name = change.name.trim();
      if (name === "") return INVALID;
      const topic = await liveTopic(db, change.topicId);
      if (!topic) return UNKNOWN;
      if (name === topic.name) return INVALID;
      const at = clock.now();
      await send(db, [
        db.update(topics).set({ name }).where(eq(topics.id, topic.id)),
        db.run(sql`INSERT INTO topic_aliases (topic_id, alias, created_at)
          VALUES (${topic.id}, ${topic.name}, ${at}) ON CONFLICT (topic_id, alias) DO NOTHING`),
        db.insert(topicEdits).values({
          kind: "rename",
          topicId: topic.id,
          detail: JSON.stringify({ from: topic.name, to: name }),
          editor: editor.id,
          at,
        }),
        auditRow(db, editor, "topic_rename", at, { topicId: topic.id }),
      ]);
      return { kind: "ok", topicId: topic.id, slug: topic.slug };
    },

    async setTopicImage(editor: DeskEditor, change: TopicImage): Promise<TopicEditResult> {
      if (!isId(change?.topicId) || typeof change.hidden !== "boolean") return INVALID;
      const topic = await liveTopic(db, change.topicId);
      if (!topic) return UNKNOWN;
      const latest = await db
        .select({ hidden: imageHides.hidden })
        .from(imageHides)
        .where(eq(imageHides.topicId, topic.id))
        .orderBy(desc(imageHides.at), desc(imageHides.id))
        .limit(1)
        .get();
      if ((latest?.hidden ?? false) === change.hidden) return INVALID;
      const at = clock.now();
      await send(db, [
        db.insert(imageHides).values({
          topicId: topic.id,
          hidden: change.hidden,
          editor: editor.id,
          at,
        }),
        auditRow(db, editor, change.hidden ? "topic_image_hide" : "topic_image_show", at, {
          topicId: topic.id,
        }),
      ]);
      return { kind: "ok", topicId: topic.id, slug: topic.slug };
    },

    async reassignEcho(editor: DeskEditor, change: EchoReassign): Promise<TopicEditResult> {
      if (!isId(change?.echoId) || !isId(change?.topicId)) return INVALID;
      const [echo, topic] = await Promise.all([
        db
          .select({ id: echoes.id, topicId: echoes.topicId })
          .from(echoes)
          .where(eq(echoes.id, change.echoId))
          .get(),
        liveTopic(db, change.topicId),
      ]);
      if (!echo || !topic) return UNKNOWN;
      if (echo.topicId === topic.id) return INVALID;
      if (topic.imported) return INVALID;
      if (echo.topicId !== null) {
        const current = await db
          .select({ importedFrom: topics.importedFrom })
          .from(topics)
          .where(eq(topics.id, echo.topicId))
          .get();
        if (current?.importedFrom != null) return INVALID;
      }
      const at = clock.now();
      const run = await latestComputed(db);
      await send(db, [
        db.insert(topicEdits).values({
          kind: "reassign",
          topicId: topic.id,
          otherTopicId: echo.topicId,
          echoId: echo.id,
          editor: editor.id,
          at,
        }),
        db.update(echoes).set({ topicId: topic.id }).where(eq(echoes.id, echo.id)),
        auditRow(db, editor, "topic_reassign", at, {
          echoId: echo.id,
          from: echo.topicId,
          to: topic.id,
        }),
      ]);
      if (run !== null) {
        await recount(
          db,
          run,
          clock,
          echo.topicId === null ? [topic.id] : [echo.topicId, topic.id],
        );
      }
      return { kind: "ok", topicId: topic.id, slug: topic.slug };
    },
  };
}
