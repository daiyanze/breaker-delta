/**
 * Content database schema. Same schema for D1 and local SQLite.
 * Keep this file in step with migrations/: migrations only add. A test in
 * apps/pipeline (`test/schema.test.ts`) compares the two. docs/schema.md
 * describes each table. Times are epoch milliseconds.
 */

import { ChangeTypeSchema, SourceCategorySchema } from "@bd/contracts";
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

/** A Zod enum's values in the non-empty tuple shape drizzle's `enum` takes. */
function values<T extends string>(options: readonly T[]): [T, ...T[]] {
  return options as [T, ...T[]];
}

/** `column IN ('a', 'b')`, for a CHECK that holds an enum drizzle only types. */
function oneOf(column: string, options: readonly string[]) {
  return sql.raw(`${column} IN (${options.map((o) => `'${o}'`).join(", ")})`);
}

/** Single-row table: the validated settings JSON. */
export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  json: text("json").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const settingsHistory = sqliteTable("settings_history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  json: text("json").notNull(),
  changedAt: integer("changed_at").notNull(),
});

export const sourceGroups = sqliteTable("source_groups", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** 1 = discovery, 2 = spread, 3 = verification only (never yields echoes). */
  layer: integer("layer").notNull(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  minIntervalMinutes: integer("min_interval_minutes").notNull().default(60),
});

// --------------------------------------------- a source group's facts (ADR 0021)

/** What a source group is. Written by `syncSources` only (#325). */
export const sourceFacts = sqliteTable(
  "source_facts",
  {
    groupId: text("group_id").primaryKey(),
    category: text("category", { enum: values(SourceCategorySchema.options) }).notNull(),
    /** When a run found the group gone from the source list; null while it is listed. */
    delistedAt: integer("delisted_at"),
  },
  () => [check("source_facts_category", oneOf("category", SourceCategorySchema.options))],
);

/** A source group's description in one language. Written by `syncSources` only (#325). */
export const sourceTexts = sqliteTable(
  "source_texts",
  {
    groupId: text("group_id").notNull(),
    lang: text("lang").notNull(),
    description: text("description").notNull(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.lang] })],
);

/** The names of a source group's members. Written by `syncSources` only (#325). */
export const sourceMembers = sqliteTable(
  "source_members",
  {
    groupId: text("group_id").notNull(),
    /** The member's place in the source list's order. */
    position: integer("position").notNull(),
    name: text("name").notNull(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.position] })],
);

// ---------------------------------------------------------------- runs

/** One pipeline run. `slot` is unique: a slot can only run once. */
export const runs = sqliteTable("runs", {
  slot: text("slot").primaryKey(),
  status: text("status", { enum: ["running", "done", "failed"] }).notNull(),
  startedAt: integer("started_at").notNull(),
  finishedAt: integer("finished_at"),
  /** Epoch ms until which a runner holds this run. Null: nobody does. */
  leaseUntil: integer("lease_until"),
  /**
   * Rows the run wrote through its handle, steps and the runner's own
   * records included, as D1 bills them (#449); null when the database
   * cannot tell. A resumed run counts from where it resumed.
   */
  rowsWritten: integer("rows_written"),
  /**
   * Times the desk retried the slot (#453): the runner opens a done or failed
   * run again only for that. `retriedAt` (epoch ms) and `retriedBy` (the
   * editor's id) are the latest retry's; `desk_audit` keeps every one.
   */
  retries: integer("retries").notNull().default(0),
  retriedAt: integer("retried_at"),
  retriedBy: text("retried_by"),
});

/** One finished or failed step of a run (the step runner, #171). */
export const runSteps = sqliteTable(
  "run_steps",
  {
    slot: text("slot").notNull(),
    step: text("step").notNull(),
    status: text("status", { enum: ["done", "failed"] }).notNull(),
    attempts: integer("attempts").notNull(),
    /** The step's result as JSON: ids and counts, never fetched text. */
    output: text("output"),
    /** A short error class and message for a failed step. */
    error: text("error"),
    /** Rows its attempts wrote, as D1 bills them (#449); null when the database cannot tell. */
    rowsWritten: integer("rows_written"),
    finishedAt: integer("finished_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.slot, t.step] })],
);

export const scanResults = sqliteTable(
  "scan_results",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    slot: text("slot").notNull(),
    groupId: text("group_id").notNull(),
    ok: integer("ok", { mode: "boolean" }).notNull(),
    httpStatus: integer("http_status"),
    itemCount: integer("item_count").notNull().default(0),
    error: text("error"),
  },
  (t) => [
    index("scan_results_slot").on(t.slot),
    index("scan_results_group_ok").on(t.groupId, t.ok, t.slot),
  ],
);

// ------------------------------------------------------------- content (#17)

/** One item on one source, identified by its normalised URL. */
export const echoes = sqliteTable(
  "echoes",
  {
    id: text("id").primaryKey(),
    url: text("url").notNull().unique(),
    groupId: text("group_id").notNull(),
    /** The source's own title, as fetched. Data, never instructions. */
    title: text("title").notNull(),
    /** BCP 47 language of `title`; "und" when unknown. */
    lang: text("lang").notNull().default("und"),
    /** The source's own excerpt, when it gives one. */
    excerpt: text("excerpt"),
    publishedAt: integer("published_at"),
    firstSeenAt: integer("first_seen_at").notNull(),
    firstSlot: text("first_slot").notNull(),
    /** Null until assign places it. */
    topicId: text("topic_id"),
    /**
     * The preview image the publisher offers for this echo (ADR 0031): its
     * feed's thumbnail or its page's `og:image`, checked by code. The
     * address only, never the image. Null when there is none.
     */
    imageUrl: text("image_url"),
    imageWidth: integer("image_width"),
    imageHeight: integer("image_height"),
    /**
     * The scope the assign model gave this echo (#655): `pass`, `block` or
     * `unknown`; null when it was not asked. A `block` echo never counts
     * toward forming a wave (`inScope` in `@bd/core`).
     */
    scope: text("scope", { enum: ["pass", "block", "unknown"] }),
  },
  (t) => [
    index("echoes_topic").on(t.topicId),
    index("echoes_group").on(t.groupId, t.firstSeenAt),
    index("echoes_seen").on(t.firstSeenAt),
  ],
);

/**
 * The heat a source reported for an echo at one run. A `WITHOUT ROWID`
 * table (migration `0014`, #449), which drizzle cannot declare: the
 * migration is where it is said, and `schema.test.ts` checks it.
 */
export const echoMetrics = sqliteTable(
  "echo_metrics",
  {
    echoId: text("echo_id").notNull(),
    slot: text("slot").notNull(),
    heat: real("heat").notNull().default(0),
    seenAt: integer("seen_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.echoId, t.slot] })],
);

/** echo: not a wave yet; up: a wave; flat: a wave that has gone flat. */
export const TOPIC_STATES = ["echo", "up", "flat"] as const;

/** radar's event states (ADR 0038). */
export const EVENT_STATES = ["echo", "resonance", "wave", "ebb", "closed"] as const;

/** A set of echoes about the same thing. State and dates are set by code. */
export const topics = sqliteTable(
  "topics",
  {
    id: text("id").primaryKey(),
    /** Stable once given; an old slug keeps naming its topic after a merge. */
    slug: text("slug").notNull().unique(),
    /** The name the assign model proposed. Used for the shortlist, not shown. */
    name: text("name").notNull(),
    state: text("state", { enum: TOPIC_STATES }).notNull().default("echo"),
    createdAt: integer("created_at").notNull(),
    formedAt: integer("formed_at"),
    wentFlatAt: integer("went_flat_at"),
    /** Set when this topic was merged into another; its slug then redirects. */
    mergedInto: text("merged_into"),
    mergedAt: integer("merged_at"),
    /**
     * Where an imported topic came from (ADR 0029): "pre-1.0" for the old
     * program's topics, null for every topic a run made. An imported topic
     * is frozen: assign, compute and rebuild leave it alone, and the desk
     * refuses merge, split and reassign on it.
     */
    importedFrom: text("imported_from"),
    /**
     * The slug an imported topic had on the old site (ADR 0029, decision 1),
     * often with CJK characters; `/topic/<legacy_slug>` answers 301 to
     * `slug`. Null for every topic a run made.
     */
    legacySlug: text("legacy_slug"),
    /**
     * The category the assign model gave this topic when it created it
     * (#655): one of `topicCategories`, or null.
     */
    category: text("category"),
    /**
     * The topic's latest radar state (ADR 0038, migration 0024): echo,
     * resonance, wave, ebb or closed. Null until radar computed it.
     */
    eventState: text("event_state", { enum: EVENT_STATES }),
  },
  (t) => [
    index("topics_state").on(t.state),
    uniqueIndex("topics_legacy_slug").on(t.legacySlug),
    check("topics_state", oneOf("state", TOPIC_STATES)),
  ],
);

/** Other names a topic is known by, for the assign shortlist. */
export const topicAliases = sqliteTable(
  "topic_aliases",
  {
    topicId: text("topic_id").notNull(),
    alias: text("alias").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.topicId, t.alias] }), index("topic_aliases_alias").on(t.alias)],
);

const TOPIC_EDIT_KINDS = ["merge", "split", "rename", "reassign"] as const;

/**
 * Audit trail of topic corrections. A merge or a split writes one row per
 * echo it moves, so a clipping can say which topic it came from.
 */
export const topicEdits = sqliteTable(
  "topic_edits",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    kind: text("kind", { enum: TOPIC_EDIT_KINDS }).notNull(),
    /** The topic the edit leaves in place: the survivor, the renamed one, the target. */
    topicId: text("topic_id").notNull(),
    /** The other topic: merged away, split off, or the echo's previous one. */
    otherTopicId: text("other_topic_id"),
    echoId: text("echo_id"),
    /** JSON with ids and names only (e.g. the old and new name). */
    detail: text("detail"),
    /** The desk editor's id, or "pipeline". */
    editor: text("editor").notNull(),
    at: integer("at").notNull(),
  },
  (t) => [
    index("topic_edits_topic").on(t.topicId, t.at),
    check("topic_edits_kind", oneOf("kind", TOPIC_EDIT_KINDS)),
  ],
);

/**
 * The desk's hide and show of a topic's image (ADR 0031, section 6), one row
 * per action, never edited (invariant 4): a topic's latest row decides.
 */
export const imageHides = sqliteTable(
  "image_hides",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    topicId: text("topic_id").notNull(),
    hidden: integer("hidden", { mode: "boolean" }).notNull(),
    /** The desk editor's id. */
    editor: text("editor").notNull(),
    at: integer("at").notNull(),
  },
  (t) => [
    index("image_hides_topic").on(t.topicId, t.at),
    check("image_hides_hidden", sql`hidden IN (0, 1)`),
  ],
);

/**
 * One attention vote on a topic (#675, migration `0022`): the content type
 * and five axes the model gave, and the score code computed from them with
 * the slot's `attentionWeights`. A round is a topic's votes in one slot; its
 * score is the floor of their mean (`roundScore` in `@bd/core`). Rows are
 * only added (invariant 4).
 */
export const topicAttention = sqliteTable(
  "topic_attention",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    topicId: text("topic_id").notNull(),
    slot: text("slot").notNull(),
    /** 1, or 2 for the second vote near the threshold. */
    vote: integer("vote").notNull(),
    /** The topic's participants when it was scored; a round is redone when they double. */
    participants: integer("participants").notNull(),
    contentType: text("content_type").notNull(),
    significance: integer("significance").notNull(),
    novelty: integer("novelty").notNull(),
    credibility: integer("credibility").notNull(),
    resonance: integer("resonance").notNull(),
    actionability: integer("actionability").notNull(),
    /** Code's weighted sum, 0 to 100 (`attentionScore`). */
    score: integer("score").notNull(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    promptVersion: text("prompt_version"),
    at: integer("at").notNull(),
  },
  (t) => [
    index("topic_attention_topic").on(t.topicId, t.slot),
    check("topic_attention_vote", sql`vote IN (1, 2)`),
    check("topic_attention_score", sql`score BETWEEN 0 AND 100`),
  ],
);

/**
 * A topic's state, height and rank at one run, computed by `@bd/core`. A
 * `WITHOUT ROWID` table (migration `0014`, #449), like `echoMetrics`.
 */
export const wavePoints = sqliteTable(
  "wave_points",
  {
    slot: text("slot").notNull(),
    topicId: text("topic_id").notNull(),
    state: text("state", { enum: TOPIC_STATES }).notNull(),
    height: real("height").notNull(),
    /** Null when the topic is not up. */
    rank: integer("rank"),
    sourceCount: integer("source_count").notNull(),
    echoCount: integer("echo_count").notNull(),
    /** #676: participants that joined within `momentumHours`; null unless up (migration 0023). */
    newParticipants: integer("new_participants"),
  },
  (t) => [
    primaryKey({ columns: [t.slot, t.topicId] }),
    index("wave_points_topic").on(t.topicId, t.slot),
    check("wave_points_state", oneOf("state", TOPIC_STATES)),
  ],
);

/**
 * radar's result for a topic at one slot (ADR 0038, migration 0024): what
 * `evaluate` in `@breakerdelta/radar` returned. A `WITHOUT ROWID` table,
 * which drizzle cannot declare: the migration says it. An echo's row is
 * written only when its revision moved or the slot already has it (#449).
 */
export const eventPoints = sqliteTable(
  "event_points",
  {
    slot: text("slot").notNull(),
    topicId: text("topic_id").notNull(),
    state: text("state", { enum: EVENT_STATES }).notNull(),
    early: real("early").notNull(),
    heat: real("heat").notNull(),
    peakHeat: real("peak_heat").notNull(),
    /** When it first became a wave; null while it never was. */
    waveAt: integer("wave_at"),
    /** Its first forming participant's first sighting; 0 with none. */
    firstSeenAt: integer("first_seen_at").notNull(),
    /** First sighting to the first mainstream outlet (L2); null until one. */
    leadHours: real("lead_hours"),
    /** First sighting to becoming a wave (L1); null while it never was. */
    toWaveHours: real("to_wave_hours"),
    momentum: integer("momentum").notNull(),
    rising: integer("rising", { mode: "boolean" }).notNull(),
    participants: integer("participants").notNull(),
    revision: integer("revision").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.slot, t.topicId] }),
    index("event_points_topic").on(t.topicId, t.slot),
    check("event_points_state", oneOf("state", EVENT_STATES)),
  ],
);

/**
 * radar's delivery record (ADR 0038): what the morning mail carried, per
 * event and revision. `WITHOUT ROWID` (migration 0024). Rows are only added.
 */
export const eventDeliveries = sqliteTable(
  "event_deliveries",
  {
    eventId: text("event_id").notNull(),
    revision: integer("revision").notNull(),
    kind: text("kind", { enum: ["alert", "digest"] }).notNull(),
    reason: text("reason"),
    at: integer("at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.revision, t.kind, t.at] }),
    check("event_deliveries_kind", sql`kind IN ('alert', 'digest')`),
  ],
);

const SUMMARY_REASONS = ["formed", "new_echoes", "rewrite"] as const;

/**
 * One summary attempt. A published version is never edited (invariant 4);
 * corrections and withdrawals are rows in `corrections`. A discarded attempt
 * (it failed validation) has no version and is never shown.
 */
export const summaries = sqliteTable(
  "summaries",
  {
    id: text("id").primaryKey(),
    topicId: text("topic_id").notNull(),
    /** 1, 2, ... per topic for published versions; null when discarded. */
    version: integer("version"),
    status: text("status", { enum: ["published", "discarded"] }).notNull(),
    /** Why it was written; the site words it per language. */
    reason: text("reason", { enum: SUMMARY_REASONS }).notNull(),
    /** The provider name from settings that wrote it. */
    writer: text("writer").notNull(),
    /** The fact gate's label (ADR 0006). */
    unverified: integer("unverified", { mode: "boolean" }).notNull().default(false),
    /**
     * The fact gate's second rule (#659): a name or figure in the texts is in
     * none of the cited sources. Shown as unverified, with its own note.
     */
    factsNotFound: integer("facts_not_found", { mode: "boolean" }).notNull().default(false),
    /** False when enrich could not fetch the sources' text. */
    sourceTextRead: integer("source_text_read", { mode: "boolean" }).notNull().default(true),
    /** JSON array of the model's risk flags. */
    riskFlags: text("risk_flags").notNull().default("[]"),
    slot: text("slot").notNull(),
    createdAt: integer("created_at").notNull(),
    /** The model that wrote it (#48). Null on rows written before #48. */
    model: text("model"),
    /** The version of the prompt it was sent (#48); null while unversioned. */
    promptVersion: text("prompt_version"),
  },
  (t) => [
    uniqueIndex("summaries_version").on(t.topicId, t.version),
    check("summaries_reason", oneOf("reason", SUMMARY_REASONS)),
    check(
      "summaries_version",
      sql.raw(
        "(status = 'published' AND version IS NOT NULL) OR (status = 'discarded' AND version IS NULL)",
      ),
    ),
  ],
);

/** A summary's text in one language. */
export const summaryTexts = sqliteTable(
  "summary_texts",
  {
    summaryId: text("summary_id").notNull(),
    lang: text("lang").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
  },
  (t) => [primaryKey({ columns: [t.summaryId, t.lang] })],
);

/** The echoes a summary cites, by id only (invariant 2). */
export const summaryEvidence = sqliteTable(
  "summary_evidence",
  {
    summaryId: text("summary_id").notNull(),
    echoId: text("echo_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.summaryId, t.echoId] }),
    index("summary_evidence_echo").on(t.echoId),
  ],
);

/** The change feed: seven types (ADR 0014). */
export const events = sqliteTable(
  "events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    type: text("type", { enum: values(ChangeTypeSchema.options) }).notNull(),
    topicId: text("topic_id").notNull(),
    slot: text("slot").notNull(),
    at: integer("at").notNull(),
    summaryId: text("summary_id"),
    verdictId: text("verdict_id"),
    correctionId: text("correction_id"),
    /** JSON with numbers and ids written by code (e.g. the 24-hour change). */
    detail: text("detail"),
  },
  (t) => [
    uniqueIndex("events_formed_once").on(t.topicId).where(sql`type = 'wave_formed'`),
    uniqueIndex("events_detected_once")
      .on(t.topicId, t.type, t.slot)
      .where(sql`type IN ('wave_rising', 'went_flat')`),
    uniqueIndex("events_summary_once").on(t.summaryId).where(sql`type = 'summary_updated'`),
    index("events_slot").on(t.slot),
    check("events_type", oneOf("type", ChangeTypeSchema.options)),
  ],
);

/**
 * Predictions, verdicts, evidence and review attempts (#79) are no longer
 * written or read: the feature was removed (ADR 0033). The tables stay, and
 * cleanup still removes a deleted topic's rows, until a later release drops
 * them (migrations only add; a drop takes two releases).
 *
 * The review criterion, registered once in the same write as the wave
 * forming, with a hash of its text. Never edited.
 */
export const predictions = sqliteTable(
  "predictions",
  {
    id: text("id").primaryKey(),
    topicId: text("topic_id").notNull().unique(),
    /** The first summary, which proposed the criterion. */
    summaryId: text("summary_id").notNull(),
    lang: text("lang").notNull(),
    criterion: text("criterion").notNull(),
    /** SHA-256 of `criterion`, lower-case hex. */
    hash: text("hash").notNull(),
    registeredAt: integer("registered_at").notNull(),
    dueAt: integer("due_at").notNull(),
  },
  (t) => [index("predictions_due").on(t.dueAt)],
);

const VERDICT_STATUSES = ["proposed", "confirmed"] as const;
const OUTCOMES = ["hit", "partial", "miss", "undetermined"] as const;

/** Verdicts are only added; a revision is a new row (ADR 0013). */
export const verdicts = sqliteTable(
  "verdicts",
  {
    id: text("id").primaryKey(),
    predictionId: text("prediction_id").notNull(),
    outcome: text("outcome", { enum: OUTCOMES }).notNull(),
    /** proposed: by the model, not confirmed by a person yet. */
    status: text("status", { enum: VERDICT_STATUSES }).notNull(),
    lang: text("lang").notNull(),
    reason: text("reason").notNull(),
    /** JSON array of outside evidence ids the verdict cites. */
    evidenceIds: text("evidence_ids").notNull().default("[]"),
    /** The verdict this one revises; null for the first. */
    revises: text("revises"),
    /** The provider that proposed it. */
    writer: text("writer"),
    /** The desk editor who confirmed or overruled it. */
    editor: text("editor"),
    decidedAt: integer("decided_at").notNull(),
  },
  (t) => [
    index("verdicts_prediction").on(t.predictionId, t.decidedAt),
    check("verdicts_outcome", oneOf("outcome", OUTCOMES)),
    check("verdicts_status", oneOf("status", VERDICT_STATUSES)),
  ],
);

export const EVIDENCE_KINDS = ["news", "pageviews"] as const;

/**
 * Outside evidence the review run fetched for a prediction (#79), never one
 * of the system's own echoes. A verdict cites these by id.
 */
export const evidence = sqliteTable(
  "evidence",
  {
    id: text("id").primaryKey(),
    predictionId: text("prediction_id").notNull(),
    /** The verification adapter's `sourceId`. */
    sourceId: text("source_id").notNull(),
    kind: text("kind", { enum: EVIDENCE_KINDS }).notNull(),
    /** Normalised, as fetched; never an echo's URL. */
    url: text("url").notNull(),
    /** As the source gave it (fetched text). */
    title: text("title").notNull(),
    publisher: text("publisher").notNull(),
    publishedAt: integer("published_at"),
    /** JSON with numbers written by code (pageviews: views, days). */
    detail: text("detail"),
    fetchedAt: integer("fetched_at").notNull(),
  },
  (t) => [
    index("evidence_prediction").on(t.predictionId),
    check("evidence_kind", oneOf("kind", EVIDENCE_KINDS)),
  ],
);

/**
 * A due prediction the review tried without writing a verdict (#79): every
 * source down, the model failed, or its answer was refused. The review takes
 * the least recently tried last, so these do not hold others back.
 */
export const reviewAttempts = sqliteTable("review_attempts", {
  predictionId: text("prediction_id").primaryKey(),
  attempts: integer("attempts").notNull(),
  lastAttemptAt: integer("last_attempt_at").notNull(),
});

const CORRECTION_KINDS = ["correction", "withdrawal"] as const;

/** A correction or withdrawal of one summary version (ADR 0006). */
export const corrections = sqliteTable(
  "corrections",
  {
    id: text("id").primaryKey(),
    summaryId: text("summary_id").notNull(),
    kind: text("kind", { enum: CORRECTION_KINDS }).notNull(),
    editor: text("editor").notNull(),
    at: integer("at").notNull(),
  },
  (t) => [
    index("corrections_summary").on(t.summaryId),
    check("corrections_kind", oneOf("kind", CORRECTION_KINDS)),
  ],
);

/** A correction's note to readers, in one language. */
export const correctionTexts = sqliteTable(
  "correction_texts",
  {
    correctionId: text("correction_id").notNull(),
    lang: text("lang").notNull(),
    text: text("text").notNull(),
  },
  (t) => [primaryKey({ columns: [t.correctionId, t.lang] })],
);

// ------------------------------------------------------- model usage (#48)

export const MODEL_TASKS = ["assign", "summarize"] as const;
export const MODEL_CALL_OUTCOMES = ["ok", "invalid", "error"] as const;

/**
 * One HTTP call a model step made in a run (#48). No key, no messages and
 * no error text. Totals per day group by the slot's day.
 */
export const modelCalls = sqliteTable(
  "model_calls",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    slot: text("slot").notNull(),
    task: text("task", { enum: MODEL_TASKS }).notNull(),
    /** The provider name from settings. */
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    promptVersion: text("prompt_version"),
    /** ok: a valid answer; invalid: an answer that failed checks; error: none. */
    outcome: text("outcome", { enum: MODEL_CALL_OUTCOMES }).notNull(),
    /** True when an earlier provider of the same chain call had failed. */
    fallback: integer("fallback", { mode: "boolean" }).notNull().default(false),
    /** From the response's `usage`; null when it did not say. */
    promptTokens: integer("prompt_tokens"),
    completionTokens: integer("completion_tokens"),
    totalTokens: integer("total_tokens"),
    /** For an `error` row: the judge's `FailureKind` (migration 0025); null otherwise and before it. */
    failure: text("failure"),
    /** For an `error` row the provider answered with an error status: that status. */
    httpStatus: integer("http_status"),
    at: integer("at").notNull(),
  },
  (t) => [
    index("model_calls_slot").on(t.slot),
    check("model_calls_task", oneOf("task", MODEL_TASKS)),
    check("model_calls_outcome", oneOf("outcome", MODEL_CALL_OUTCOMES)),
  ],
);

// ---------------------------------------------- model job queue (ADR 0025)

export const MODEL_JOB_TASKS = ["summarize"] as const;
export const MODEL_JOB_STATUSES = [
  "pending",
  "answered",
  "failed",
  "used",
  "rejected",
  "expired",
] as const;
export type ModelJobStatus = (typeof MODEL_JOB_STATUSES)[number];

/**
 * One job the summarize step handed to the owner's machine (ADR 0025, #457).
 * Ids, states and times only: the request and the answer are blobs under
 * `raw/<createdSlot>/jobs/<id>/` (invariant 6). At most one open job
 * (pending or answered) per wave and task.
 */
export const modelJobs = sqliteTable(
  "model_jobs",
  {
    id: text("id").primaryKey(),
    task: text("task", { enum: MODEL_JOB_TASKS }).notNull(),
    topicId: text("topic_id").notNull(),
    /** The summary reason the job was made for; a job for another reason is not used. */
    reason: text("reason").notNull(),
    /** The slot of the run that made it; its blobs live under this slot. */
    createdSlot: text("created_slot").notNull(),
    promptVersion: text("prompt_version"),
    status: text("status", { enum: MODEL_JOB_STATUSES }).notNull(),
    createdAt: integer("created_at").notNull(),
    answeredAt: integer("answered_at"),
    /** The model the runner reported, checked; null until answered. */
    model: text("model"),
    /**
     * Which posted answer was accepted: its blob is
     * `raw/<createdSlot>/jobs/<id>/answer-<answerId>.json`, set by the same
     * conditional update that accepts it, so a losing post cannot replace it.
     */
    answerId: text("answer_id"),
    /** The slot whose summarize step used the answer. */
    usedSlot: text("used_slot"),
  },
  (t) => [
    uniqueIndex("model_jobs_open")
      .on(t.topicId, t.task)
      .where(sql`status IN ('pending', 'answered')`),
    index("model_jobs_topic").on(t.topicId, t.task, t.createdAt),
    index("model_jobs_pending").on(t.createdAt).where(sql`status = 'pending'`),
    index("model_jobs_created").on(t.createdAt),
    check("model_jobs_task", oneOf("task", MODEL_JOB_TASKS)),
    check("model_jobs_status", oneOf("status", MODEL_JOB_STATUSES)),
  ],
);

/**
 * One job the assign step handed to the owner's machine (ADR 0030, #603): a
 * batch of echoes without a topic and its shortlist. Ids, states and times
 * only: the request (which holds the batch's echo ids) and the answer are
 * blobs under `raw/<createdSlot>/jobs/<id>/` (invariant 6). Its own table:
 * `model_jobs` checks `task` against summarize alone, and a migration only
 * adds.
 */
export const assignJobs = sqliteTable(
  "assign_jobs",
  {
    id: text("id").primaryKey(),
    /** The slot of the run that made it; its blobs live under this slot. */
    createdSlot: text("created_slot").notNull(),
    promptVersion: text("prompt_version"),
    status: text("status", { enum: MODEL_JOB_STATUSES }).notNull(),
    createdAt: integer("created_at").notNull(),
    answeredAt: integer("answered_at"),
    /** The model the runner reported, checked; null until answered. */
    model: text("model"),
    /** Which posted answer was accepted, as in `model_jobs`. */
    answerId: text("answer_id"),
    /** The slot whose assign step used the answer. */
    usedSlot: text("used_slot"),
  },
  (t) => [
    index("assign_jobs_open")
      .on(t.createdAt)
      .where(sql`status IN ('pending', 'answered', 'failed')`),
    index("assign_jobs_created").on(t.createdAt),
    check("assign_jobs_status", oneOf("status", MODEL_JOB_STATUSES)),
  ],
);

const DESK_METHODS = ["local", "password", "access", "proxy"] as const;

/**
 * The desk's audit log (#74, ADR 0011): one row per desk action, written by
 * the pipeline in the same call that does the action. `action` is open
 * (each desk tab adds its own); password sign-in reads its failures back
 * from here to pause after five.
 */
export const deskAudit = sqliteTable(
  "desk_audit",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** The editor's id from the sign-in method: an email, a proxy's user, "this-machine". */
    editor: text("editor").notNull(),
    method: text("method", { enum: DESK_METHODS }).notNull(),
    action: text("action").notNull(),
    /** JSON with ids only; never a password or a subscriber address. */
    detail: text("detail"),
    at: integer("at").notNull(),
  },
  (t) => [
    index("desk_audit_action").on(t.method, t.action, t.at),
    check("desk_audit_method", oneOf("method", DESK_METHODS)),
  ],
);

const SETUP_STEPS = ["summaries", "sources", "scan", "finished"] as const;

/**
 * First-run setup (#153): one row per step the desk has settled. A step
 * with no row is not done, so setup resumes at the first one missing.
 * `choice` is the provider preset, `none` when summaries were skipped, or
 * null. Never a key: a key goes to the local key file or a Worker secret.
 */
export const setupSteps = sqliteTable(
  "setup_steps",
  {
    step: text("step", { enum: SETUP_STEPS }).primaryKey(),
    choice: text("choice"),
    editor: text("editor").notNull(),
    at: integer("at").notNull(),
  },
  () => [check("setup_steps_step", oneOf("step", SETUP_STEPS))],
);
