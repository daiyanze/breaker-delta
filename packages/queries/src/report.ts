/**
 * A period's report (owner, 2026-12-20, "先出规则汇总版"): each topic's
 * tallest point at the runs of a day, a week or a month, read from
 * `wave_points`, which the retention step keeps for every wave topic. No
 * model text and nothing decided here: heights are the runs' own
 * (invariant 1). A topic merged away counts as the topic it was merged
 * into, and every topic is named as it stands on the board now.
 */
import { REPORT_WAVES_MAX, type Report, type ReportKind } from "@bd/contracts";
import { slotId, slotStart } from "@bd/core";
import { wavePoints } from "@bd/db";
import { and, asc, eq, gte, lt, lte, sql } from "drizzle-orm";
import type { QueryContext } from "./context.ts";
import { periodDays, periodOf } from "./periods.ts";
import { dayOf, dayStart, instant } from "./time.ts";
import { survivors, wavesAt } from "./waves.ts";

/** The waves a report lists when the caller names no limit. */
const DEFAULT_LIMIT = 10;

export async function report(
  ctx: QueryContext,
  opts: { kind: ReportKind; period?: string; limit?: number },
): Promise<Report | null> {
  const board = await ctx.board();
  if (board === null) return null;
  const { timeZone } = await ctx.settings();
  const boardAt = slotStart(board);
  const { kind } = opts;
  const period = opts.period ?? periodOf(kind, dayOf(boardAt, timeZone));
  const days = periodDays(kind, period);
  if (days === null) return null;
  const from = dayStart(days.first, timeZone);
  const to = dayStart(days.next, timeZone);
  if (from > boardAt) return null;

  // Every point of a topic up at a run in the period, as of the board.
  const [points, before, after, survivor] = await Promise.all([
    ctx.db
      .select({ id: wavePoints.topicId, slot: wavePoints.slot, height: wavePoints.height })
      .from(wavePoints)
      .where(
        and(
          eq(wavePoints.state, "up"),
          gte(wavePoints.slot, slotId(from, 1)),
          lt(wavePoints.slot, slotId(to, 1)),
          lte(wavePoints.slot, board),
        ),
      )
      .orderBy(asc(wavePoints.slot), asc(wavePoints.topicId)),
    ctx.db
      .select({ slot: sql<string | null>`MAX(${wavePoints.slot})` })
      .from(wavePoints)
      .where(and(eq(wavePoints.state, "up"), lt(wavePoints.slot, slotId(from, 1))))
      .get(),
    ctx.db
      .select({ slot: sql<string | null>`MIN(${wavePoints.slot})` })
      .from(wavePoints)
      .where(
        and(
          eq(wavePoints.state, "up"),
          gte(wavePoints.slot, slotId(to, 1)),
          lte(wavePoints.slot, board),
        ),
      )
      .get(),
    survivors(ctx),
  ]);
  if (points.length === 0) return null;

  // In slot order, so the first run of a peak is the one kept.
  const peaks = new Map<string, { height: number; slot: string }>();
  for (const p of points) {
    const id = survivor.get(p.id) ?? p.id;
    const was = peaks.get(id);
    if (was === undefined || p.height > was.height)
      peaks.set(id, { height: p.height, slot: p.slot });
  }
  const waves = await wavesAt(ctx, board, [...peaks.keys()]);
  const listed = waves
    .map((w) => ({ wave: w, peak: peaks.get(w.id) }))
    .flatMap(({ wave, peak }) => (peak === undefined ? [] : [{ wave, peak }]))
    .sort(
      (a, b) =>
        b.peak.height - a.peak.height ||
        (a.peak.slot < b.peak.slot ? -1 : a.peak.slot > b.peak.slot ? 1 : 0) ||
        (a.wave.slug < b.wave.slug ? -1 : 1),
    );
  if (listed.length === 0) return null;
  const near = (slot: string | null) =>
    slot === null ? null : periodOf(kind, dayOf(slotStart(slot), timeZone));
  const inPeriod = (ms: number) => ms >= from && ms < to;
  const limit = Math.max(0, Math.min(REPORT_WAVES_MAX, Math.floor(opts.limit ?? DEFAULT_LIMIT)));
  return {
    kind,
    period,
    from: instant(from, timeZone),
    to: instant(to, timeZone),
    complete: to <= boardAt,
    waveCount: listed.length,
    formedCount: listed.filter(({ wave }) => inPeriod(wave.formedAt)).length,
    waves: listed.slice(0, limit).map(({ wave, peak }) => ({
      slug: wave.slug,
      headlines: wave.headlines,
      shortTitles: wave.shortTitles,
      sourceHeadline: wave.sourceHeadline,
      peak: peak.height,
      peakAt: instant(slotStart(peak.slot), timeZone),
      formed: inPeriod(wave.formedAt),
      category: wave.category,
    })),
    // The nearest period with a wave up on either side, so neither link leads nowhere.
    earlier: near(before?.slot ?? null),
    later: near(after?.slot ?? null),
  };
}
