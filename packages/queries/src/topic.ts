/** One topic's page, as of the board. */
import type { EventFacts, TopicLookup, TopicPage } from "@bd/contracts";
import { leadTimes, slotStart } from "@bd/core";
import { events, runSteps, topicEdits, topics, wavePoints } from "@bd/db";
import { and, asc, eq, lte, sql } from "drizzle-orm";
import { among, type QueryContext } from "./context.ts";
import { echoItems, echoRows } from "./echoes.ts";
import { nextSlotStart } from "./editions.ts";
import { eventFactsAt } from "./events.ts";
import { importedPage } from "./imported.ts";
import { summaryHistory } from "./summaries.ts";
import { instant } from "./time.ts";
import { namesOf, peaksOf, survivors, topicRef, type Wave, wavesAt } from "./waves.ts";

/**
 * A merged topic forwards to the one it was merged into, and an imported
 * topic's old slug to its own. An imported topic has its own page shape
 * (`importedPage`). Null for a slug that names no topic, or one that is not
 * a wave on the board.
 */
export async function topic(ctx: QueryContext, slug: string): Promise<TopicLookup | null> {
  const row = await ctx.db
    .select({
      id: topics.id,
      slug: topics.slug,
      mergedInto: topics.mergedInto,
      importedFrom: topics.importedFrom,
    })
    .from(topics)
    .where(eq(topics.slug, slug))
    .get();
  if (row === undefined) {
    // An imported topic's old slug (ADR 0029, decision 1) moves to its own.
    const old = await ctx.db
      .select({ slug: topics.slug })
      .from(topics)
      .where(eq(topics.legacySlug, decoded(slug)))
      .get();
    return old === undefined || old.slug === slug ? null : { kind: "redirect", to: old.slug };
  }
  if (row.importedFrom !== null) {
    const page = await importedPage(ctx, row);
    return page === null ? null : { kind: "imported", topic: page };
  }
  if (row.mergedInto !== null) {
    const into = (await survivors(ctx)).get(row.id) ?? row.mergedInto;
    const target = await ctx.db
      .select({ slug: topics.slug })
      .from(topics)
      .where(eq(topics.id, into))
      .get();
    return target === undefined || target.slug === slug
      ? null
      : { kind: "redirect", to: target.slug };
  }
  const board = await ctx.board();
  if (board === null) return null;
  const [wave] = await wavesAt(ctx, board, [row.id]);
  return wave === undefined ? null : { kind: "topic", topic: await page(ctx, board, wave) };
}

/** `slug` with its percent escapes decoded (an old slug's CJK arrives so), or as given. */
function decoded(slug: string): string {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

/** The topics merged into `id`, directly or through another, with their edits' echoes. */
async function mergesInto(ctx: QueryContext, board: string, id: string) {
  const ids = [...(await survivors(ctx))].filter(([, end]) => end === id).map(([from]) => from);
  if (ids.length === 0) return { ids, merged: [], slugOf: new Map<string, string>() };
  const rows = await ctx.db
    .select({
      id: topics.id,
      slug: topics.slug,
      mergedAt: topics.mergedAt,
    })
    .from(topics)
    .where(sql`${topics.id} IN ${among(ids)}`)
    .orderBy(asc(topics.mergedAt), asc(topics.id));
  const moved = await ctx.db
    .select({ echoId: topicEdits.echoId, from: topicEdits.otherTopicId })
    .from(topicEdits)
    .where(and(eq(topicEdits.kind, "merge"), sql`${topicEdits.otherTopicId} IN ${among(ids)}`))
    .orderBy(asc(topicEdits.at), asc(topicEdits.id));
  const slugs = new Map(rows.map((r) => [r.id, r.slug]));
  const names = await namesOf(ctx, board, ids);
  // The first merge that moved an echo says where it came from.
  const slugOf = new Map<string, string>();
  for (const { echoId, from } of moved) {
    const slug = from === null ? undefined : slugs.get(from);
    if (echoId !== null && slug !== undefined && !slugOf.has(echoId)) slugOf.set(echoId, slug);
  }
  const merged = rows.flatMap((r) => {
    const name = names.get(r.id);
    const echoCount = new Set(
      moved.flatMap((m) => (m.from === r.id && m.echoId !== null ? [m.echoId] : [])),
    ).size;
    if (name === undefined || r.mergedAt === null || echoCount === 0) return [];
    return [
      {
        slug: r.slug,
        sourceHeadline: name.sourceHeadline,
        shortTitles: name.shortTitles,
        mergedAt: r.mergedAt,
        echoCount,
      },
    ];
  });
  return { ids, merged, slugOf };
}

/**
 * When a wave with no summary yet should get one (#513). The board's run's
 * select step left the waves over its budget `waiting`, in order, and each
 * next run takes `summariesPerRun` of them first (`apps/pipeline`'s
 * select.ts). A wave at place `i` in that list is written `i /
 * summariesPerRun` runs after the next one; a wave not in it (it became due
 * after that step, or the step kept no output) on the next run. Null when
 * no summary is written at all (`summariesPerRun` 0).
 */
async function expectedSummaryAt(
  ctx: QueryContext,
  board: string,
  topicId: string,
  runIntervalMinutes: number,
  summariesPerRun: number,
): Promise<string | null> {
  if (summariesPerRun <= 0) return null;
  const { timeZone } = await ctx.settings();
  const row = await ctx.db
    .select({ output: runSteps.output })
    .from(runSteps)
    .where(and(eq(runSteps.slot, board), eq(runSteps.step, "select"), eq(runSteps.status, "done")))
    .get();
  let waiting: unknown = [];
  try {
    waiting = (JSON.parse(row?.output ?? "null") as { waiting?: unknown } | null)?.waiting ?? [];
  } catch {
    waiting = [];
  }
  const place = Array.isArray(waiting) ? waiting.indexOf(topicId) : -1;
  const runsAfterNext = place < 0 ? 0 : Math.floor(place / summariesPerRun);
  const next = nextSlotStart(ctx.now, runIntervalMinutes);
  return instant(next + runsAfterNext * runIntervalMinutes * 60_000, timeZone);
}

async function page(ctx: QueryContext, board: string, wave: Wave): Promise<TopicPage> {
  // The page's reads go out together where one does not need another's rows
  // (#514): on Cloudflare each statement is a round trip to D1.
  const [
    { timeZone, runIntervalMinutes, relatedWaves, summariesPerRun, mediaGroups },
    mergedInto,
    echoed,
  ] = await Promise.all([
    ctx.settings(),
    mergesInto(ctx, board, wave.id),
    echoRows(ctx, sql`e.topic_id = ${wave.id} AND e.first_slot <= ${board}`),
  ]);
  const time = (ms: number) => instant(ms, timeZone);
  const { ids: mergedIds, merged, slugOf } = mergedInto;
  const rest = Promise.all([
    ctx.db
      .select({ slot: wavePoints.slot, height: wavePoints.height })
      .from(wavePoints)
      .where(
        and(
          eq(wavePoints.topicId, wave.id),
          lte(wavePoints.slot, board),
          sql`${wavePoints.state} <> 'echo'`,
        ),
      )
      .orderBy(asc(wavePoints.slot)),
    peaksOf(ctx, board, [wave.id]),
    ctx.db
      .select({ at: events.at })
      .from(events)
      .where(
        and(eq(events.topicId, wave.id), eq(events.type, "went_flat"), lte(events.slot, board)),
      ),
    wavesAt(ctx, board, "up"),
    // Merged since the run: its slug now leads to another page, maybe this one.
    survivors(ctx),
    eventFactsAt(ctx, board, [wave.id]),
  ]);
  // Select only takes waves that are up; read beside the echoes (#513, #514).
  const expectedAt =
    wave.state === "up"
      ? expectedSummaryAt(ctx, board, wave.id, runIntervalMinutes, summariesPerRun)
      : Promise.resolve(null);
  // Unhandled while the echoes are read; awaited below.
  rest.catch(() => {});
  expectedAt.catch(() => {});

  // #677: how early the story was seen, over the echoes the topic has now.
  const lead = leadTimes(
    echoed.rows.map((e) => ({ id: e.id, groupId: e.groupId, firstSeenAt: e.firstSeenAt, heat: 0 })),
    wave.formedAt,
    mediaGroups,
  );
  const minutes = (ms: number | null) => (ms === null ? null : Math.floor(ms / 60_000));
  const items = await echoItems(ctx, board, echoed.rows.reverse());
  const origin = items[0]?.groupId;
  const clippings = items.map((item) => ({
    ...item,
    role: item.groupId === origin ? ("origin" as const) : ("pickup" as const),
    mergedFrom: slugOf.get(item.id) ?? null,
  }));
  const history = await summaryHistory(ctx, board, wave.id, {
    clippings: new Set(clippings.map((c) => c.id)),
    expectedAt: await expectedAt,
  });
  const [points, peaks, flat, up, away, facts] = await rest;
  const peak = peaks.get(wave.id) ?? {
    height: wave.height,
    at: wave.formedAt,
  };
  const moments: { at: number; kind: (typeof history.moments)[number]["kind"] }[] = [
    { at: wave.formedAt, kind: "formed" },
    ...history.moments,
    ...merged.map((m) => ({ at: m.mergedAt, kind: "merged" as const })),
    ...flat.map((f) => ({ at: f.at, kind: "went_flat" as const })),
  ];
  const last = points.at(-1);
  if (last !== undefined && peak.at !== slotStart(last.slot)) {
    moments.push({ at: peak.at, kind: "peak" });
  }

  return {
    id: wave.id,
    slug: wave.slug,
    headlines: wave.headlines,
    shortTitles: wave.shortTitles,
    sourceHeadline: wave.sourceHeadline,
    state: wave.state,
    height: wave.height,
    change24h: wave.change24h,
    rank: wave.rank,
    sourceCount: wave.sourceCount,
    echoCount: wave.echoCount,
    formedAt: time(wave.formedAt),
    peak: { height: peak.height, at: time(peak.at) },
    wentFlatAt: wave.wentFlatAt === null ? null : time(wave.wentFlatAt),
    leadTime: leadTimeOf(facts.get(wave.id), minutes(lead.toWave) ?? 0, minutes(lead.toMedia)),
    // ADR 0031, section 4: as `waveImages` chooses, from the clippings, which
    // are oldest first and already carry only images that may be shown.
    image:
      [
        ...clippings.filter((c) => c.role === "origin"),
        ...clippings.filter((c) => c.role === "pickup"),
      ].find((c) => c.image !== null)?.image ?? null,
    event: facts.get(wave.id) ?? null,
    history: {
      points: points.map((p) => ({
        slot: p.slot,
        at: time(slotStart(p.slot)),
        height: p.height,
      })),
      annotations: moments
        .sort((a, b) => a.at - b.at)
        .map((m) => ({ at: time(m.at), kind: m.kind })),
    },
    summary: history.summary,
    earlierVersions: history.earlierVersions,
    corrections: history.corrections,
    clippings,
    // No relation between topics is stored: the other waves up now, by rank,
    // are what the page's band is named for ("Also up right now").
    related: up
      .filter((w) => w.id !== wave.id && !away.has(w.id))
      .slice(0, relatedWaves)
      .map(topicRef),
    mergedFrom: merged.map((m) => ({ ...m, mergedAt: time(m.mergedAt) })),
  };
}

/**
 * The lead times the page tells: radar's when it has facts (ADR 0038,
 * section 7: hours to the wave, and to the first mainstream outlet), else
 * v2's (#677), in minutes.
 */
function leadTimeOf(
  facts: EventFacts | undefined,
  toWave: number,
  toMedia: number | null,
): TopicPage["leadTime"] {
  if (facts === undefined) return { toWave, toMedia };
  const minutes = (hours: number) => Math.max(0, Math.floor(hours * 60));
  return {
    toWave: facts.toWaveHours === null ? toWave : minutes(facts.toWaveHours),
    toMedia: facts.leadHours === null ? null : minutes(facts.leadHours),
  };
}
