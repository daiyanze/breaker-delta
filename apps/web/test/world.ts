/**
 * The content the query layer's checks read, written by hand: one busy day,
 * a run that failed, a slot with no run, and a run still going. Made-up
 * titles on `.example` hosts; nothing here was fetched (invariant 6).
 *
 * The site is in Tokyo. The board is the 14:00 run (slot 20261119T0500); it
 * is 15:07, and the 15:00 run (0600) has written everything but its end.
 */
import { slotId, slotStart } from "@bd/core";
import {
  corrections,
  correctionTexts,
  drizzleOver,
  echoes,
  events,
  predictions,
  runs,
  scanResults,
  settings,
  settingsHistory,
  sourceFacts,
  sourceGroups,
  sourceMembers,
  sourceTexts,
  summaries,
  summaryEvidence,
  summaryTexts,
  topicEdits,
  topics,
  verdicts,
  wavePoints,
} from "@bd/db";
import type { Database } from "@bd/ports";

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
/** 15:07 in Tokyo. */
export const NOW = Date.UTC(2026, 10, 19, 6, 7);
export const BOARD = "20261119T0500";
export const RUNNING = "20261119T0600";
/** 10:00 in Tokyo: the run failed after it wrote its points. */
export const FAILED = "20261119T0100";
/** 09:00 in Tokyo: no run. */
export const SKIPPED = "20261119T0000";
/** The first run: 12:00 in Tokyo the day before. */
export const FIRST = "20261118T0300";

/** A time in UTC on a day of November 2026. */
export const at = (day: number, hour: number, minute = 0) => Date.UTC(2026, 10, day, hour, minute);
const iso = (ms: number) => `${new Date(ms + 9 * HOUR).toISOString().slice(0, 19)}+09:00`;
export const tokyo = iso;

/**
 * The source list the written world stores, as `syncSources` would write it:
 * a `source_groups` row (layer 1 is first-hand, 2 relaying), a `source_facts`
 * row, a text a language and a member row a member (none: the group is its
 * one member). `papers_d` is switched off at the desk; `unlisted_z` has a row
 * and no facts, so it is no source.
 */
export const SOURCES = [
  {
    id: "forum_a",
    name: "Forum A",
    layer: 1,
    category: "forum",
    texts: { en: "A forum about chips", zh: "一个论坛" },
    members: ["Front page", "New"],
  },
  {
    id: "press_b",
    name: "Press B",
    layer: 2,
    category: "press",
    texts: { en: "Outlets, counted as one" },
    members: ["One", "Two", "Three"],
  },
  {
    id: "labs_c",
    name: "Labs C",
    layer: 1,
    category: "lab_blog",
    texts: { en: "Lab blogs" },
    members: ["Lab"],
  },
  {
    id: "papers_d",
    name: "Papers D",
    layer: 1,
    category: "papers",
    texts: { en: "Papers" },
    members: [],
    enabled: false,
  },
  {
    id: "never_e",
    name: "Never scanned E",
    layer: 2,
    category: "search",
    texts: { en: "Not scanned yet" },
    members: ["Search"],
  },
] as const;

/** The sources of the written world, as `sources()` orders them: by layer, then id. */
export const SOURCE_IDS = ["forum_a", "labs_c", "papers_d", "never_e", "press_b"];

/** The display settings the written world stores: low enough for its few rows to reach them. */
export const DISPLAY = {
  trendRuns: 4,
  relatedWaves: 3,
  classifiedsShown: 2,
  recentScans: 3,
  failingAfterMissed: 2,
  stubDays: 7,
  overdueGraceDays: 3,
};

/** What the written world stores when a check names no settings. */
export const WORLD_SETTINGS = {
  summarizeProviders: [{ name: "writer-a", baseUrl: "https://llm.example/v1", model: "m" }],
  timeZone: "Asia/Tokyo",
};

const HASH = (c: string) => c.repeat(64);

export interface World {
  /** Stored settings, on top of `DISPLAY`; a writer and Tokyo when omitted. */
  settings?: Record<string, unknown>;
}

/** Everything a full day of runs, desk actions and one unfinished run leaves behind. */
export async function writeWorld(database: Database, world: World = {}): Promise<void> {
  const db = drizzleOver(database);
  const put = async (
    table: Parameters<typeof db.insert>[0],
    rows: readonly Record<string, unknown>[],
  ) => {
    // One row a statement: D1 binds at most 100 values.
    for (const row of rows) await db.insert(table).values(row as never);
  };

  const json = JSON.stringify({ ...DISPLAY, ...(world.settings ?? WORLD_SETTINGS) });
  await put(settings, [{ id: 1, json, updatedAt: at(18, 2) }]);
  await put(settingsHistory, [{ json, changedAt: at(18, 2) }]);

  // ------------------------------------------------------------------ runs
  const runRows: Record<string, unknown>[] = [];
  for (let ms = slotStart(FIRST); ms <= slotStart(BOARD); ms += HOUR) {
    const slot = slotId(ms, 60);
    if (slot === SKIPPED) continue;
    const status = slot === FAILED ? "failed" : "done";
    runRows.push({ slot, status, startedAt: ms + 60_000, finishedAt: ms + 180_000 });
  }
  runRows.push({ slot: RUNNING, status: "running", startedAt: NOW - 60_000 });
  await put(runs, runRows);
  const slots = runRows.map((r) => r.slot as string);

  // ---------------------------------------------------------------- topics
  const topic = (
    id: string,
    state: string,
    formedAt: number | null,
    more: Record<string, unknown> = {},
  ) => ({
    id,
    slug: `${id}-slug`,
    name: `model name ${id}`,
    state,
    createdAt: 1,
    formedAt,
    ...more,
  });
  await put(topics, [
    topic("rise", "up", at(12, 9)),
    topic("today", "up", at(19, 2)),
    topic("fall", "up", at(14, 2)),
    topic("gone", "up", at(16, 4)),
    topic("again", "up", at(15, 4)),
    topic("draft", "up", at(19, 3)),
    topic("flat", "flat", at(5, 0), { wentFlatAt: at(19, 4) }),
    // The running run brought it back up; on the board it is still flat.
    topic("back", "up", at(6, 0)),
    topic("old", "up", at(11, 0), { mergedInto: "older", mergedAt: at(14, 1) }),
    topic("older", "up", at(11, 1), { mergedInto: "rise", mergedAt: at(15, 1) }),
    topic("pair", "echo", null),
    // Formed by the running run.
    topic("next", "up", slotStart(RUNNING)),
  ]);

  // ---------------------------------------------------------------- echoes
  const echo = (
    id: string,
    groupId: string,
    topicId: string | null,
    seen: number,
    title: string,
    more: Record<string, unknown> = {},
  ) => ({
    id,
    url: `https://${groupId.replace("_", "-")}.example/${id}`,
    groupId,
    topicId,
    title,
    lang: "en",
    firstSeenAt: seen,
    firstSlot: slotId(seen, 60),
    ...more,
  });
  await put(echoes, [
    echo("r1", "forum_a", "rise", at(12, 1), "Chipmaker names a new chief"),
    echo("r2", "press_b", "rise", at(12, 5), "The chief is named"),
    echo("r3", "labs_c", "rise", at(19, 1, 30), "A lab replies"),
    // Moved here by two merges: seen first by far.
    echo("o1", "press_b", "rise", at(11, 0), "An older story"),
    echo("o2", "forum_a", "rise", at(11, 2), "Another older story"),
    echo("t1", "press_b", "today", at(19, 1, 10), "ÉCOLE opens a CHIP lab"),
    echo("t2", "forum_a", "today", at(19, 1, 40), "École lab, in short"),
    echo("t3", "labs_c", "today", at(19, 2, 2), "We open a lab"),
    echo("f1", "labs_c", "fall", at(14, 1), "A model fades"),
    echo("f2", "press_b", "fall", at(14, 2), "The model fades, we write"),
    echo("g1", "labs_c", "gone", at(16, 3), "A recall"),
    echo("g2", "press_b", "gone", at(16, 4), "The recall"),
    echo("a1", "labs_c", "again", at(15, 3), "A leak"),
    echo("a2", "press_b", "again", at(15, 4), "The leak"),
    echo("d1", "labs_c", "draft", at(19, 2, 50), "A draft rule"),
    echo("d2", "press_b", "draft", at(19, 2, 55), "The draft rule"),
    echo("l1", "labs_c", "flat", at(5, 0), "Quiet now"),
    echo("l2", "press_b", "flat", at(5, 1), "Quiet now too"),
    echo("b1", "labs_c", "back", at(6, 0), "Was flat"),
    echo("b2", "press_b", "back", at(6, 1), "Was flat too"),
    echo("b3", "forum_a", "back", at(19, 6, 2), "Is back"),
    echo("p1", "forum_a", "pair", at(19, 3, 1), "Two sources so far"),
    echo("p2", "press_b", "pair", at(19, 3, 2), "Two sources, not three"),
    echo("s1", "forum_a", null, at(19, 4, 10), "A chip on its own", { lang: "und" }),
    echo("s2", "unlisted_z", null, at(19, 4, 20), "From a group the list has not"),
    echo("s3", "forum_a", null, at(18, 14, 50), "Late yesterday in Tokyo"),
    echo("s4", "forum_a", null, at(18, 15, 5), "Early today in Tokyo"),
    echo("s5", "forum_a", null, at(1, 0), "CHIP, three weeks ago"),
    echo("n1", "forum_a", "next", at(19, 6, 1), "Chip news of the running run"),
    echo("n2", "press_b", "next", at(19, 6, 2), "More news of the running run"),
  ]);

  await put(topicEdits, [
    {
      kind: "merge",
      topicId: "older",
      otherTopicId: "old",
      echoId: "o1",
      editor: "ed",
      at: at(14, 1),
    },
    {
      kind: "merge",
      topicId: "rise",
      otherTopicId: "older",
      echoId: "o1",
      editor: "ed",
      at: at(15, 1),
    },
    {
      kind: "merge",
      topicId: "rise",
      otherTopicId: "older",
      echoId: "o2",
      editor: "ed",
      at: at(15, 1),
    },
  ]);

  // ----------------------------------------------------------- wave points
  const points: Record<string, unknown>[] = [];
  const line = (topicId: string, from: number, height: (i: number) => number, sources: number) => {
    slots
      .filter((s) => slotStart(s) >= from)
      .forEach((slot) => {
        const i = (slotStart(slot) - slotStart(BOARD)) / HOUR;
        const state = "up";
        points.push({
          slot,
          topicId,
          state,
          height: height(i),
          sourceCount: sources,
          echoCount: sources,
        });
      });
  };
  line("rise", at(12, 9), (i) => 100 + 2 * i, 3);
  line("today", at(19, 2), (i) => 80 + 10 * i, 3);
  line("fall", at(14, 2), (i) => 60 - i, 2);
  line("gone", at(16, 4), () => 50, 2);
  line("again", at(15, 4), () => 40, 2);
  line("draft", at(19, 3), () => 30, 2);
  line("next", slotStart(RUNNING), () => 200, 2);
  // Not a wave yet a day before the board: no base for a 24-hour change.
  points.push({
    slot: "20261118T0400",
    topicId: "draft",
    state: "echo",
    height: 3,
    sourceCount: 1,
    echoCount: 1,
  });
  // Not a wave yet in the run before it formed.
  points.push({
    slot: "20261118T2300",
    topicId: "today",
    state: "echo",
    height: 5,
    sourceCount: 2,
    echoCount: 2,
  });
  points.push({
    slot: BOARD,
    topicId: "pair",
    state: "echo",
    height: 8,
    sourceCount: 2,
    echoCount: 2,
  });
  for (const s of slots.filter((s) => s >= FIRST && s < "20261119T0400")) {
    points.push({
      slot: s,
      topicId: "flat",
      state: "up",
      height: 20,
      sourceCount: 2,
      echoCount: 2,
    });
  }
  points.push({
    slot: "20261119T0400",
    topicId: "flat",
    state: "flat",
    height: 6,
    sourceCount: 2,
    echoCount: 2,
  });
  points.push({
    slot: FIRST,
    topicId: "back",
    state: "up",
    height: 25,
    sourceCount: 2,
    echoCount: 2,
  });
  points.push({
    slot: "20261118T0400",
    topicId: "back",
    state: "flat",
    height: 4,
    sourceCount: 2,
    echoCount: 2,
  });
  points.push({
    slot: RUNNING,
    topicId: "back",
    state: "up",
    height: 90,
    sourceCount: 3,
    echoCount: 3,
  });
  const tallest = new Map<string, Record<string, unknown>[]>();
  for (const p of points) {
    if (p.state !== "up") continue;
    tallest.set(p.slot as string, [...(tallest.get(p.slot as string) ?? []), p]);
  }
  for (const list of tallest.values()) {
    list.sort((a, b) => (b.height as number) - (a.height as number));
    list.forEach((p, i) => {
      p.rank = i + 1;
    });
  }
  await put(wavePoints, points);

  // ------------------------------------------------------------- summaries
  const summary = async (
    id: string,
    topicId: string,
    version: number | null,
    createdAt: number,
    evidence: string[],
    text: string,
    more: Record<string, unknown> = {},
  ) => {
    const status = version === null ? "discarded" : "published";
    const reason = version === 1 || version === null ? "formed" : "new_echoes";
    const slot = slotId(createdAt, 60);
    await put(summaries, [
      { id, topicId, version, status, reason, writer: "writer-a", slot, createdAt, ...more },
    ]);
    if (version === null) return;
    await put(summaryTexts, [
      { summaryId: id, lang: "en", title: `${text} title`, body: `${text} body, about a chip` },
      { summaryId: id, lang: "ja", title: `${text} 題`, body: `${text} 本文` },
    ]);
    await put(
      summaryEvidence,
      evidence.map((echoId) => ({ summaryId: id, echoId })),
    );
  };
  await summary("rise-1", "rise", 1, at(18, 5, 3), ["r1", "r2"], "First words");
  await summary("rise-2", "rise", 2, at(19, 2, 3), ["r1", "r3"], "Second words", {
    unverified: true,
    sourceTextRead: false,
    writer: "writer-b",
  });
  await summary("rise-3", "rise", 3, at(19, 6, 3), ["r1"], "Words of the running run");
  await summary("fall-1", "fall", 1, at(18, 6, 3), ["f1", "f2"], "Fading words");
  await summary("gone-1", "gone", 1, at(18, 7, 3), ["g1"], "Withdrawn words");
  await summary("again-1", "again", 1, at(18, 8, 3), ["a1"], "Wrong words");
  await summary("again-2", "again", 2, at(19, 1, 3), ["a1", "a2"], "Right words");
  await summary("draft-x", "draft", null, at(19, 4, 3), [], "");
  await summary("flat-1", "flat", 1, at(18, 4, 3), ["l1", "l2"], "Quiet words");
  await summary("old-1", "old", 1, at(18, 3, 3), ["o1"], "Merged words");

  const fix = async (
    id: string,
    summaryId: string,
    kind: string,
    when: number,
    texts: Record<string, string>,
  ) => {
    await put(corrections, [{ id, summaryId, kind, editor: "ed", at: when }]);
    const rows = Object.entries(texts).map(([lang, text]) => ({ correctionId: id, lang, text }));
    await put(correctionTexts, rows);
  };
  await fix("fix-rise", "rise-1", "correction", at(18, 9), { en: "It was two, not three." });
  await fix("pull-gone", "gone-1", "withdrawal", at(19, 6, 5), { en: "It named the wrong maker." });
  await fix("fix-again", "again-1", "correction", at(18, 10), { en: "Wrong words was wrong." });
  await fix("pull-again", "again-1", "withdrawal", at(18, 11), {});

  // ------------------------------------------------- predictions, verdicts
  const prediction = (
    id: string,
    topicId: string,
    summaryId: string,
    registeredAt: number,
    hash: string,
  ) => ({
    id,
    topicId,
    summaryId,
    lang: "en",
    criterion: `The test of ${topicId}`,
    hash: HASH(hash),
    registeredAt,
    dueAt: registeredAt + 14 * DAY,
  });
  await put(predictions, [
    prediction("p-old", "old", "old-1", at(1, 0), "a"),
    prediction("p-flat", "flat", "flat-1", at(4, 0), "b"),
    prediction("p-fall", "fall", "fall-1", at(5, 2), "c"),
    prediction("p-rise", "rise", "rise-1", at(12, 9), "d"),
    prediction("p-again", "again", "again-1", at(18, 8), "e"),
    prediction("p-gone", "gone", "gone-1", at(1, 1), "f"),
    prediction("p-next", "next", "rise-3", slotStart(RUNNING), "0"),
  ]);
  const verdict = (
    id: string,
    predictionId: string,
    outcome: string,
    status: string,
    decidedAt: number,
    revises: string | null = null,
  ) => ({
    id,
    predictionId,
    outcome,
    status,
    lang: "en",
    reason: `Because ${id}`,
    decidedAt,
    revises,
  });
  await put(verdicts, [
    verdict("v-old", "p-old", "hit", "confirmed", at(16, 0)),
    verdict("v-flat-1", "p-flat", "undetermined", "confirmed", at(18, 12)),
    verdict("v-flat-2", "p-flat", "partial", "confirmed", at(19, 6, 4), "v-flat-1"),
    verdict("v-gone", "p-gone", "miss", "proposed", at(15, 2)),
  ]);

  // ---------------------------------------------------------------- events
  const event = (
    type: string,
    topicId: string,
    slot: string,
    when: number,
    more: Record<string, unknown> = {},
  ) => ({ type, topicId, slot, at: when, ...more });
  await put(events, [
    event("wave_formed", "old", "20261118T0300", at(18, 3), { summaryId: "old-1" }),
    event("wave_formed", "rise", "20261118T0500", at(18, 5), { summaryId: "rise-1" }),
    event("went_flat", "back", "20261118T0400", at(18, 4)),
    event("corrected", "rise", "20261118T0900", at(18, 9), { correctionId: "fix-rise" }),
    event("corrected", "again", "20261118T1000", at(18, 10), { correctionId: "fix-again" }),
    event("withdrawn", "again", "20261118T1100", at(18, 11), { correctionId: "pull-again" }),
    event("summary_updated", "again", FAILED, at(19, 1), { summaryId: "again-2" }),
    event("wave_rising", "rise", "20261119T0200", at(19, 2), {
      detail: JSON.stringify({ from: 60.4, to: 94.2, percent: 56 }),
    }),
    event("summary_updated", "rise", "20261119T0200", at(19, 2), { summaryId: "rise-2" }),
    event("went_flat", "flat", "20261119T0400", at(19, 4)),
    event("verdict", "gone", "20261119T0500", at(19, 5, 10), { verdictId: "v-gone" }),
    event("summary_updated", "rise", RUNNING, slotStart(RUNNING), { summaryId: "rise-3" }),
    event("wave_formed", "next", RUNNING, slotStart(RUNNING)),
    event("withdrawn", "gone", RUNNING, at(19, 6, 5), { correctionId: "pull-gone" }),
    event("verdict", "flat", RUNNING, at(19, 6, 4), { verdictId: "v-flat-2" }),
  ]);

  // ----------------------------------------------------------------- scans
  const scan = (slot: string, groupId: string, ok: boolean) => ({ slot, groupId, ok });
  const lastFour = ["20261119T0200", "20261119T0300", "20261119T0400", BOARD];
  await put(scanResults, [
    ...lastFour.map((slot, i) => scan(slot, "forum_a", i !== 0)),
    ...lastFour.map((slot, i) => scan(slot, "press_b", i !== 3)),
    ...lastFour.map((slot, i) => scan(slot, "labs_c", i < 2)),
    ...lastFour.map((slot) => scan(slot, "papers_d", true)),
    scan(RUNNING, "forum_a", false),
    scan(RUNNING, "never_e", true),
  ]);
  await writeSources(db);
}

/** The rows of `SOURCES`, and a row with no facts. */
async function writeSources(db: ReturnType<typeof drizzleOver>): Promise<void> {
  for (const s of SOURCES) {
    const enabled = "enabled" in s ? s.enabled : true;
    await db.insert(sourceGroups).values({ id: s.id, name: s.name, layer: s.layer, enabled });
    await db.insert(sourceFacts).values({ groupId: s.id, category: s.category });
    for (const [lang, description] of Object.entries(s.texts)) {
      await db.insert(sourceTexts).values({ groupId: s.id, lang, description });
    }
    for (const [position, name] of s.members.entries()) {
      await db.insert(sourceMembers).values({ groupId: s.id, position, name });
    }
  }
  await db.insert(sourceGroups).values({ id: "unlisted_z", name: "Unlisted Z", layer: 2 });
}

/**
 * Runs and waves only, for the edition queries (#144): settings, the runs
 * given, and each wave's points at every run in which it has a height, with
 * the rank its height gives it. Each wave has one echo, so a name.
 */
export async function writeRuns(
  database: Database,
  world: {
    settings: Record<string, unknown>;
    /** Interval changes, oldest first; the settings' own interval throughout when none. */
    intervals?: readonly { minutes: number; from: number }[];
    runs: readonly { slot: string; status: "done" | "failed" | "running" }[];
    waves: Readonly<Record<string, { formedAt: number; height: (slot: string) => number | null }>>;
  },
): Promise<void> {
  const db = drizzleOver(database);
  const json = JSON.stringify(world.settings);
  await db.insert(settings).values({ id: 1, json, updatedAt: 1 });
  for (const { minutes, from } of world.intervals ?? []) {
    const then = JSON.stringify({ ...world.settings, runIntervalMinutes: minutes });
    await db.insert(settingsHistory).values({ json: then, changedAt: from });
  }
  const waves = Object.entries(world.waves);
  for (const [id, { formedAt }] of waves) {
    const slug = `${id}-slug`;
    await db.insert(topics).values({ id, slug, name: id, state: "up", createdAt: 1, formedAt });
    await db.insert(echoes).values({
      id: `e-${id}`,
      url: `https://forum-a.example/${id}`,
      groupId: "forum_a",
      title: `The echo of ${id}`,
      firstSeenAt: formedAt,
      firstSlot: "20260101T0000",
      topicId: id,
    });
  }
  for (const { slot, status } of world.runs) {
    await db.insert(runs).values({ slot, status, startedAt: slotStart(slot) });
    const up = waves
      .flatMap(([topicId, { height }]) => {
        const h = height(slot);
        return h === null ? [] : [{ topicId, height: h }];
      })
      .sort((a, b) => b.height - a.height);
    for (const [i, { topicId, height }] of up.entries()) {
      await db.insert(wavePoints).values({
        slot,
        topicId,
        state: "up",
        height,
        rank: i + 1,
        sourceCount: 1,
        echoCount: 1,
      });
    }
  }
}
