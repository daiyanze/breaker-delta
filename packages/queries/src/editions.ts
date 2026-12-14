/**
 * Editions: one finished run's time slot read back from `runs` and
 * `wave_points` (ADR 0015). Nothing here assumes a 60-minute interval.
 */
import {
  type Edition,
  type EditionList,
  PLAUSIBLE_CLOUD_SCRIPT,
  type RankRow,
  SettingsSchema,
  type SiteMeta,
  UMAMI_CLOUD_SCRIPT,
} from "@bd/contracts";
import { slotId, slotStart } from "@bd/core";
import { events, runs, settingsHistory, wavePoints } from "@bd/db";
import { and, asc, eq, gt, gte, lt, lte, sql } from "drizzle-orm";
import { among, DAY_MS, type QueryContext } from "./context.ts";
import { classifieds } from "./echoes.ts";
import { waveImages } from "./images.ts";
import { stubs } from "./record.ts";
import { addDays, clockOf, dayOf, dayRange, instant } from "./time.ts";
import { hasEchoes, namesOf, peaksOf, type Wave, wavesAt } from "./waves.ts";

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

/** Bars on a small paper: the number the read contract fixes (`EditionSlot.top`). */
const BARS = 3;

/**
 * The days whose editions are offered by the site's calendar, newest first:
 * the `editionDays` setting's number of them, today included (ADR 0015). A
 * limit on what the site offers (#144); retention keeps runs at least this
 * long, plus the days `trendRuns` reaches back (#459).
 */
async function offeredDays(ctx: QueryContext): Promise<string[]> {
  const { timeZone, editionDays } = await ctx.settings();
  const today = dayOf(ctx.now, timeZone);
  return Array.from({ length: editionDays }, (_, i) => addDays(today, -i));
}

/** The runs of the slots in [from, to), in order, finished or not. */
async function runsIn(ctx: QueryContext, from: number, to: number) {
  return ctx.db
    .select({ slot: runs.slot, status: runs.status })
    .from(runs)
    .where(and(gte(runs.slot, slotId(from, 1)), lt(runs.slot, slotId(to, 1))))
    .orderBy(asc(runs.slot));
}

/** Each wave's heights at the last few finished runs up to `slot`, oldest first. */
async function trends(ctx: QueryContext, slot: string, ids: readonly string[]) {
  const { trendRuns } = await ctx.settings();
  const last = sql`(SELECT r.slot FROM ${runs} r WHERE r.status = 'done' AND r.slot <= ${slot}
    ORDER BY r.slot DESC LIMIT ${trendRuns})`;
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

/**
 * One run's edition. A slot id is its date and its time (`editionList` gives
 * a day's). Only a finished run of the offered days is one: null, "not
 * found", for any other slot. With no slot it is the latest finished run,
 * null before the first and when that is older than the offered days.
 */
export async function edition(
  ctx: QueryContext,
  opts: { slot?: string } = {},
): Promise<Edition | null> {
  const slot = opts.slot ?? (await ctx.board());
  if (slot === null) return null;
  // Statements that do not need each other's rows go out together (#514): on
  // Cloudflare each one is a round trip to D1, so a page's time is the
  // length of its longest chain of statements, not their number.
  const [run, { timeZone }, offered] = await Promise.all([
    ctx.db
      .select({ slot: runs.slot })
      .from(runs)
      .where(and(eq(runs.slot, slot), eq(runs.status, "done")))
      .get(),
    ctx.settings(),
    offeredDays(ctx),
  ]);
  if (run === undefined) return null;

  const at = slotStart(slot);
  const today = dayOf(at, timeZone);
  // A run dated ahead of the site's today is on no offered day, but not older.
  const older = offered.every((day) => today < day);
  if (older || (opts.slot !== undefined && !offered.includes(today))) return null;
  const time = (ms: number) => instant(ms, timeZone);
  // The parts that do not depend on the waves start now, beside them.
  const flat24h = wentFlat24h(ctx, slot);
  const verdicts = supersededAt(ctx, slot).then((until) => stubs(ctx, slot, until));
  const ads = classifieds(ctx, slot, at);
  const waves = await wavesAt(ctx, slot, "up");
  const ids = waves.map((w) => w.id);
  const [trend, peaks, images] = await Promise.all([
    trends(ctx, slot, ids),
    peaksOf(ctx, slot, ids),
    waveImages(ctx, slot, ids),
  ]);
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
    image: images.get(w.id) ?? null,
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
      wentFlat24h: await flat24h,
    },
    verdicts: await verdicts,
    classifieds: await ads,
  };
}

/**
 * The waves up at each of `slots`: how many, and the three tallest. The same
 * waves as `edition`'s ranking: up, ever formed, with an echo and a name.
 */
async function barsOf(ctx: QueryContext, slots: readonly string[], day: string) {
  const { timeZone } = await ctx.settings();
  type Row = [string, string, number, number];
  const rows = await ctx.db.values<Row>(sql`
    SELECT wave_points.slot, wave_points.topic_id, wave_points.height, t.formed_at
    FROM wave_points JOIN topics t ON t.id = wave_points.topic_id
    WHERE wave_points.slot IN ${among(slots)} AND wave_points.state = 'up'
      AND t.formed_at IS NOT NULL AND ${hasEchoes}
    ORDER BY wave_points.slot, wave_points.rank, wave_points.topic_id`);
  const out = new Map<
    string,
    { waveCount: number; top: { height: number; formedToday: boolean }[] }
  >();
  const last = [...slots].sort().at(-1);
  if (last === undefined) return out;
  // A topic is named by the rows that named it at any of the day's runs.
  const names = await namesOf(ctx, last, [...new Set(rows.map(([, id]) => id))]);
  for (const [slot, id, height, formedAt] of rows) {
    if (!names.has(id)) continue;
    const bars = out.get(slot) ?? { waveCount: 0, top: [] };
    bars.waveCount++;
    if (bars.top.length < BARS) {
      bars.top.push({ height, formedToday: dayOf(formedAt, timeZone) === day });
    }
    out.set(slot, bars);
  }
  return out;
}

/**
 * The slots the site had in [from, to): those of each interval while it was
 * the setting. Every settings change is in `settings_history` (#19), and a
 * tick takes its slot from the settings as they are then, so a shorter or
 * longer interval does not rewrite the slots before it. Before the first
 * stored change, and with none, the earliest known interval holds.
 */
async function slotsIn(ctx: QueryContext, from: number, to: number): Promise<string[]> {
  const current = (await ctx.settings()).runIntervalMinutes;
  const rows = await ctx.db
    .select({
      at: settingsHistory.changedAt,
      interval: sql<unknown>`json_extract(${settingsHistory.json}, '$.runIntervalMinutes')`,
    })
    .from(settingsHistory)
    .where(lt(settingsHistory.changedAt, to))
    .orderBy(asc(settingsHistory.changedAt), asc(settingsHistory.id));
  // A row written before the key existed had its default; one whose value
  // the schema no longer takes says nothing, so the interval before it holds.
  const stored = rows.flatMap(({ at, interval }) => {
    const read = SettingsSchema.shape.runIntervalMinutes.safeParse(interval ?? undefined);
    return read.success ? [{ at, interval: read.data }] : [];
  });
  const out = new Set<string>();
  const periods = stored.length > 0 ? stored : [{ at: from, interval: current }];
  for (const [i, { at, interval }] of periods.entries()) {
    const step = interval * 60_000;
    const begin = i === 0 ? from : Math.max(from, at);
    const end = Math.min(to, periods[i + 1]?.at ?? to);
    // The slot `begin` falls in counts: a tick then would have run it.
    for (let ms = Math.floor(begin / step) * step; ms < end; ms += step) {
      if (ms >= from) out.add(slotId(ms, interval));
    }
  }
  return [...out];
}

/** Today when `day` is omitted. Null for a day that is not offered. */
export async function editionList(
  ctx: QueryContext,
  opts: { day?: string } = {},
): Promise<EditionList | null> {
  const { timeZone, runIntervalMinutes } = await ctx.settings();
  const today = dayOf(ctx.now, timeZone);
  const days = await offeredDays(ctx);
  const day = opts.day ?? today;
  if (!days.includes(day)) return null;

  const { from } = dayRange(days.at(-1) ?? today, timeZone);
  const nowSlot = slotId(ctx.now, runIntervalMinutes);
  const range = dayRange(day, timeZone);
  // None of these needs another's rows, so they are read together (#514).
  const [stored, first, failed, daySlots] = await Promise.all([
    runsIn(ctx, from, dayRange(today, timeZone).to),
    ctx.db
      .select({ slot: sql<string | null>`min(${runs.slot})` })
      .from(runs)
      .get(),
    ctx.db
      .select({ slot: runs.slot })
      .from(runs)
      .where(and(eq(runs.slot, nowSlot), eq(runs.status, "failed")))
      .get(),
    slotsIn(ctx, range.from, range.to),
  ]);
  const done = stored.filter((r) => r.status === "done").map((r) => r.slot);
  const exists = new Set(done.map((s) => dayOf(slotStart(s), timeZone)));
  const oldest = first?.slot ?? nowSlot;

  // Every slot of the day, and every run in it on none of them, from the
  // site's first run on.
  const slots = new Set(
    stored.map((r) => r.slot).filter((s) => dayOf(slotStart(s), timeZone) === day),
  );
  for (const slot of daySlots) {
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
    // By the clock: a slot of an earlier interval can start after `nowSlot`.
    if (slotStart(slot) > ctx.now || (slot === nowSlot && failed === undefined))
      return "upcoming" as const;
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

/** A visit counter's ID when it is switched on with one (#155), else null. */
const counting = (on: boolean, id: string): string | null => (on && id !== "" ? id : null);

/** The settings the privacy page states (#467); `newsImages` adds its line on images (ADR 0031). */
const PRIVACY_KEYS = [
  "unsubscribedDeleteDays",
  "pendingDeleteHours",
  "mailBouncesToStop",
  "newsImages",
] as const;

/**
 * When a value the privacy page states last changed: the latest history row
 * whose values differ from the row before it. A row written before a key
 * existed had its default, and so does a value the schema no longer takes.
 * The first row, the seed of the defaults, changed nothing.
 */
async function privacyChangedAt(ctx: QueryContext, timeZone: string): Promise<string | null> {
  const rows = await ctx.db
    .select({
      at: settingsHistory.changedAt,
      days: sql<unknown>`json_extract(${settingsHistory.json}, '$.unsubscribedDeleteDays')`,
      hours: sql<unknown>`json_extract(${settingsHistory.json}, '$.pendingDeleteHours')`,
      bounces: sql<unknown>`json_extract(${settingsHistory.json}, '$.mailBouncesToStop')`,
      images: sql<unknown>`json_extract(${settingsHistory.json}, '$.newsImages')`,
    })
    .from(settingsHistory)
    .orderBy(asc(settingsHistory.changedAt), asc(settingsHistory.id));
  const read = (key: (typeof PRIVACY_KEYS)[number], value: unknown) => {
    const field = SettingsSchema.shape[key];
    const parsed = field.safeParse(value ?? undefined);
    return parsed.success ? parsed.data : field.parse(undefined);
  };
  let before: string | null = null;
  let changed: number | null = null;
  for (const r of rows) {
    const now = [
      read("unsubscribedDeleteDays", r.days),
      read("pendingDeleteHours", r.hours),
      read("mailBouncesToStop", r.bounces),
      read("newsImages", r.images === null ? null : r.images === 1 || r.images === true),
    ].join(",");
    if (before !== null && now !== before) changed = r.at;
    before = now;
  }
  return changed === null ? null : instant(changed, timeZone);
}

export async function siteMeta(ctx: QueryContext): Promise<SiteMeta> {
  // Together, as in `edition` (#514).
  const [s, slot, summariesEnabled] = await Promise.all([
    ctx.settings(),
    ctx.board(),
    ctx.summaryWriter(),
  ]);
  const [run, privacyAt] = await Promise.all([
    slot === null
      ? undefined
      : ctx.db.select({ finishedAt: runs.finishedAt }).from(runs).where(eq(runs.slot, slot)).get(),
    privacyChangedAt(ctx, s.timeZone),
  ]);
  const [defaultLanguage] = s.languages;
  if (defaultLanguage === undefined) throw new Error("settings name no language");
  return {
    siteName: s.siteName,
    languages: s.languages,
    defaultLanguage,
    timeZone: s.timeZone,
    lastRunAt: slot === null ? null : instant(run?.finishedAt ?? slotStart(slot), s.timeZone),
    lastSlot: slot,
    nextRunAt: instant(nextSlotStart(ctx.now, s.runIntervalMinutes), s.timeZone),
    runIntervalMinutes: s.runIntervalMinutes,
    reviewWindowDays: s.reviewWindowDays,
    unsubscribedDeleteDays: s.unsubscribedDeleteDays,
    pendingDeleteHours: s.pendingDeleteHours,
    mailBouncesToStop: s.mailBouncesToStop,
    privacyChangedAt: privacyAt,
    tideMinWaves: s.tideMinWaves,
    indexShown: s.indexShown,
    indexFillRows: s.indexFillRows,
    ebbShown: s.ebbShown,
    latestChangesShown: s.latestChangesShown,
    newsImages: s.newsImages,
    siteCacheSeconds: s.siteCacheSeconds,
    siteSharedCacheSeconds: s.siteSharedCacheSeconds,
    apiRateLimit: s.apiRateLimit,
    summariesEnabled,
    // On once the editor chooses a delivery method and a sender (#157). The
    // site cannot see the method's credentials; without them the pipeline
    // sends nothing and stores no new address while the method is off.
    mail: { enabled: s.mailDelivery !== "off" && s.mailFromAddress !== "" },
    sisterBeats: s.sisterBeats,
    beatsDirectory: s.beatsDirectory,
    docsUrl: s.docsUrl,
    sourceRepository: s.sourceRepository,
    privacyEmail: s.privacyEmail,
    correctionsEmail: s.correctionsEmail,
    canonicalOrigin: s.canonicalOrigin,
    analytics: {
      googleAnalytics: counting(s.googleAnalyticsEnabled, s.googleAnalyticsId),
      umami: counting(s.umamiEnabled, s.umamiWebsiteId),
      plausible: counting(s.plausibleEnabled, s.plausibleDomain),
    },
    counterScripts: {
      umami: s.umamiScriptUrl || UMAMI_CLOUD_SCRIPT,
      plausible: s.plausibleScriptUrl || PLAUSIBLE_CLOUD_SCRIPT,
    },
  };
}
