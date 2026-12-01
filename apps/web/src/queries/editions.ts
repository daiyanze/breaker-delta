/**
 * Editions: one finished run's time slot read back from `runs` and
 * `wave_points` (ADR 0015). Nothing here assumes a 60-minute interval.
 */
import type { Edition, EditionList, RankRow, SiteMeta } from "@bd/contracts";
import { slotId, slotStart } from "@bd/core";
import { events, runs, wavePoints } from "@bd/db";
import { and, asc, eq, gt, gte, lt, lte, sql } from "drizzle-orm";
import { among, DAY_MS, type QueryContext } from "./context.ts";
import { classifieds } from "./echoes.ts";
import { stubs } from "./record.ts";
import { addDays, clockOf, dayOf, dayRange, instant } from "./time.ts";
import { peaksOf, type Wave, wavesAt } from "./waves.ts";

/**
 * The sea state of a run: the design's rule (`design/system/README.md`,
 * #109). `@bd/fixtures/contract` holds the same one (`seaStateFor`), and its
 * edition check fails when the two differ.
 */
export function seaState(formedToday: number): Edition["seaState"] {
  if (formedToday >= 4) return "choppy";
  return formedToday >= 2 ? "moderate" : "calm";
}

/** The start of the slot after the one `now` is in. */
export const nextSlotStart = (now: number, intervalMinutes: number) =>
  slotStart(slotId(now, intervalMinutes)) + intervalMinutes * 60_000;

/** The slots of the finished runs in [from, to), in order. */
async function doneIn(ctx: QueryContext, from: number, to: number): Promise<string[]> {
  const rows = await ctx.db
    .select({ slot: runs.slot })
    .from(runs)
    .where(
      and(eq(runs.status, "done"), gte(runs.slot, slotId(from, 1)), lt(runs.slot, slotId(to, 1))),
    )
    .orderBy(asc(runs.slot));
  return rows.map((r) => r.slot);
}

/** Each wave's heights at the last few finished runs up to `slot`, oldest first. */
async function trends(ctx: QueryContext, slot: string, ids: readonly string[]) {
  const last = sql`(SELECT r.slot FROM ${runs} r WHERE r.status = 'done' AND r.slot <= ${slot}
    ORDER BY r.slot DESC LIMIT ${ctx.site.limits.trendRuns})`;
  const rows = await ctx.db
    .select({ id: wavePoints.topicId, height: wavePoints.height })
    .from(wavePoints)
    .where(
      sql`${wavePoints.slot} IN ${last} AND ${wavePoints.state} <> 'echo'
        AND ${wavePoints.topicId} IN ${among(ids)}`,
    )
    .orderBy(asc(wavePoints.slot));
  const out = new Map<string, number[]>();
  for (const { id, height } of rows) out.set(id, [...(out.get(id) ?? []), height]);
  return out;
}

async function wentFlat24h(ctx: QueryContext, slot: string): Promise<number> {
  const start = slotStart(slot);
  const row = await ctx.db
    .select({ count: sql<number>`count(DISTINCT ${events.topicId})` })
    .from(events)
    .where(
      and(
        eq(events.type, "went_flat"),
        // Slot ids sort as text: the index on `slot` bounds the scan.
        gt(events.slot, slotId(start - DAY_MS, 1)),
        lte(events.slot, slot),
      ),
    )
    .get();
  return Number(row?.count ?? 0);
}

/** When the edition stopped being the latest: the next finished run's start, or now. */
async function supersededAt(ctx: QueryContext, slot: string): Promise<number> {
  const next = await ctx.db
    .select({ slot: runs.slot })
    .from(runs)
    .where(and(eq(runs.status, "done"), gt(runs.slot, slot)))
    .orderBy(asc(runs.slot))
    .limit(1)
    .get();
  return next === undefined ? ctx.now : slotStart(next.slot);
}

/** Only a finished run is an edition; null for any other slot. */
export async function edition(
  ctx: QueryContext,
  opts: { slot?: string } = {},
): Promise<Edition | null> {
  const slot = opts.slot ?? (await ctx.board());
  if (slot === null) return null;
  const run = await ctx.db
    .select({ slot: runs.slot })
    .from(runs)
    .where(and(eq(runs.slot, slot), eq(runs.status, "done")))
    .get();
  if (run === undefined) return null;

  const { timeZone } = await ctx.settings();
  const at = slotStart(slot);
  const today = dayOf(at, timeZone);
  const time = (ms: number) => instant(ms, timeZone);
  const waves = await wavesAt(ctx, slot, "up");
  const ids = waves.map((w) => w.id);
  const trend = await trends(ctx, slot, ids);
  const peaks = await peaksOf(ctx, slot, ids);
  const named = (w: Wave) => ({
    slug: w.slug,
    headlines: w.headlines,
    shortTitles: w.shortTitles,
    sourceHeadline: w.sourceHeadline,
  });
  const ranking: RankRow[] = waves.map((w, i) => ({
    ...named(w),
    rank: w.rank ?? i + 1,
    height: w.height,
    change24h: w.change24h,
    sourceCount: w.sourceCount,
    echoCount: w.echoCount,
    state: w.state,
    formedAt: time(w.formedAt),
    trend: trend.get(w.id) ?? [w.height],
  }));
  const formed = waves
    .filter((w) => dayOf(w.formedAt, timeZone) === today)
    .sort((a, b) => a.formedAt - b.formedAt || (a.slug < b.slug ? -1 : 1));
  const falling = waves.filter((w) => w.change24h !== null && w.change24h < 0);
  return {
    slot,
    startsAt: time(at),
    label: clockOf(at, timeZone),
    seaState: seaState(formed.length),
    waveCount: ranking.length,
    formedToday: formed.length,
    ranking,
    tideTable: formed.map((w) => ({
      slug: w.slug,
      formedAt: time(w.formedAt),
      height: w.height,
    })),
    ebb: {
      notices: falling.map((w) => {
        const peak = peaks.get(w.id) ?? { height: w.height, at };
        return {
          ...named(w),
          formedAt: time(w.formedAt),
          peak: { height: peak.height, at: time(peak.at) },
          echoCount: w.echoCount,
          height: w.height,
          change24h: w.change24h,
        };
      }),
      wentFlat24h: await wentFlat24h(ctx, slot),
    },
    verdicts: await stubs(ctx, slot, await supersededAt(ctx, slot)),
    classifieds: await classifieds(ctx, slot, at),
  };
}

/** The waves up at each of `slots`: how many, and the three tallest. */
async function barsOf(ctx: QueryContext, slots: readonly string[], day: string) {
  const { timeZone } = await ctx.settings();
  type Row = [string, number, number | null, number];
  const rows = await ctx.db.values<Row>(sql`
    SELECT slot, height, formed_at, total FROM (
      SELECT w.slot, w.height, t.formed_at,
        count(*) OVER (PARTITION BY w.slot) AS total,
        row_number() OVER (PARTITION BY w.slot ORDER BY w.rank, w.topic_id) AS n
      FROM wave_points w JOIN topics t ON t.id = w.topic_id
      WHERE w.slot IN ${among(slots)} AND w.state = 'up'
    ) WHERE n <= 3 ORDER BY slot, n`);
  const out = new Map<
    string,
    { waveCount: number; top: { height: number; formedToday: boolean }[] }
  >();
  for (const [slot, height, formedAt, total] of rows) {
    const bars = out.get(slot) ?? { waveCount: Number(total), top: [] };
    const formedToday = formedAt !== null && dayOf(formedAt, timeZone) === day;
    bars.top.push({ height, formedToday });
    out.set(slot, bars);
  }
  return out;
}

/** Today when `day` is omitted. Null for a day outside the 7 the contract lists. */
export async function editionList(
  ctx: QueryContext,
  opts: { day?: string } = {},
): Promise<EditionList | null> {
  const { timeZone, runIntervalMinutes } = await ctx.settings();
  const today = dayOf(ctx.now, timeZone);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, -i));
  const day = opts.day ?? today;
  if (!days.includes(day)) return null;

  const { from } = dayRange(days.at(-1) ?? today, timeZone);
  const done = await doneIn(ctx, from, dayRange(today, timeZone).to);
  const exists = new Set(done.map((s) => dayOf(slotStart(s), timeZone)));

  const first = await ctx.db
    .select({ slot: sql<string | null>`min(${runs.slot})` })
    .from(runs)
    .get();
  const nowSlot = slotId(ctx.now, runIntervalMinutes);
  const oldest = first?.slot ?? nowSlot;
  const failed = await ctx.db
    .select({ slot: runs.slot })
    .from(runs)
    .where(and(eq(runs.slot, nowSlot), eq(runs.status, "failed")))
    .get();

  // Every slot of the interval in the day, and every run that finished in it
  // at another interval, from the site's first run on.
  const range = dayRange(day, timeZone);
  const step = runIntervalMinutes * 60_000;
  const slots = new Set(done.filter((s) => dayOf(slotStart(s), timeZone) === day));
  for (let at = Math.ceil(range.from / step) * step; at < range.to; at += step) {
    const slot = slotId(at, runIntervalMinutes);
    if (slot >= oldest) slots.add(slot);
  }
  const printed = new Set(done);
  const bars = await barsOf(
    ctx,
    [...slots].filter((s) => printed.has(s)),
    day,
  );
  const status = (slot: string) => {
    if (printed.has(slot)) return "printed" as const;
    if (slot > nowSlot || (slot === nowSlot && failed === undefined)) return "upcoming" as const;
    return "missed" as const;
  };
  return {
    day,
    days: days.map((d) => ({ day: d, exists: exists.has(d) })),
    slots: [...slots].sort().map((slot) => ({
      slot,
      startsAt: instant(slotStart(slot), timeZone),
      label: clockOf(slotStart(slot), timeZone),
      status: status(slot),
      ...(bars.get(slot) ?? { waveCount: 0, top: [] }),
    })),
  };
}

export async function siteMeta(ctx: QueryContext): Promise<SiteMeta> {
  const s = await ctx.settings();
  const slot = await ctx.board();
  const run =
    slot === null
      ? undefined
      : await ctx.db
          .select({ finishedAt: runs.finishedAt })
          .from(runs)
          .where(eq(runs.slot, slot))
          .get();
  const [defaultLanguage] = s.languages;
  if (defaultLanguage === undefined) throw new Error("settings name no language");
  return {
    siteName: ctx.site.siteName,
    languages: s.languages,
    defaultLanguage,
    timeZone: s.timeZone,
    lastRunAt: slot === null ? null : instant(run?.finishedAt ?? slotStart(slot), s.timeZone),
    lastSlot: slot,
    nextRunAt: instant(nextSlotStart(ctx.now, s.runIntervalMinutes), s.timeZone),
    runIntervalMinutes: s.runIntervalMinutes,
    reviewWindowDays: s.reviewWindowDays,
    tideMinWaves: s.tideMinWaves,
    summariesEnabled: ctx.site.writerOutsideSettings || s.summarizeProviders.length > 0,
    mail: ctx.site.mail,
    analytics: ctx.site.analytics,
  };
}
