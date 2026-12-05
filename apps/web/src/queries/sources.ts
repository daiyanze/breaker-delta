/**
 * The source groups: their facts come from the source list the pipeline
 * stored (`ctx.sources()`), and everything measured from the echoes and the
 * scans. A source is a row of layer 1 or 2 with facts; the lists and search
 * hold the listed ones. A group out of the list keeps its page, as `off`.
 */
import type { SourceDetail, SourceGroup, SourceList } from "@bd/contracts";
import { slotStart } from "@bd/core";
import { scanResults, settingsHistory } from "@bd/db";
import { asc, sql } from "drizzle-orm";
import { DAY_MS, type QueryContext, type SourceFacts } from "./context.ts";
import { echoItems, echoRows } from "./echoes.ts";
import { addDays, dayOf, dayRange, instant } from "./time.ts";
import { topicRef, wavesAt } from "./waves.ts";

interface Counts {
  today: number;
  days14: number;
}

/** Echoes per group, today and in the last 14 days (the contract's window). */
async function echoCounts(ctx: QueryContext, slot: string): Promise<Map<string, Counts>> {
  const { timeZone } = await ctx.settings();
  const day = dayOf(ctx.now, timeZone);
  const today = dayRange(day, timeZone).from;
  const since = dayRange(addDays(day, -13), timeZone).from;
  const rows = await ctx.db.values<[string, number, number]>(sql`
    SELECT e.group_id, coalesce(sum(e.first_seen_at >= ${today}), 0), count(*)
    FROM echoes e WHERE e.first_seen_at >= ${since} AND e.first_slot <= ${slot}
    GROUP BY e.group_id`);
  return new Map(
    rows.map(([id, inDay, all]) => [id, { today: Number(inDay), days14: Number(all) }]),
  );
}

interface Scans {
  lastGood: string | null;
  lastMissed: string | null;
  /** The first good scan after the last missed one, when the last scan was good. */
  goodSince: string | null;
  /** The first missed scan after the last good one, when the last scan was missed. */
  missedSince: string | null;
  /** Scans missed in a row, up to the last. */
  missedRun: number;
}

/** Each group's scans by `slot`: every look is a range of the `scan_results_group_ok` index. */
async function scans(
  ctx: QueryContext,
  slot: string,
  ids: readonly string[],
): Promise<Map<string, Scans>> {
  type Row = [string, string | null, string | null, string | null, string | null, number];
  const last = (ok: number) => sql`(SELECT MAX(s.slot) FROM scan_results s
    WHERE s.group_id = g.value AND s.ok = ${ok} AND s.slot <= ${slot})`;
  const rows = await ctx.db.values<Row>(sql`
    SELECT gid, good, missed,
      (SELECT MIN(s.slot) FROM scan_results s WHERE s.group_id = gid AND s.ok = 1
        AND s.slot > coalesce(missed, '') AND s.slot <= ${slot}),
      (SELECT MIN(s.slot) FROM scan_results s WHERE s.group_id = gid AND s.ok = 0
        AND s.slot > coalesce(good, '') AND s.slot <= ${slot}),
      (SELECT count(*) FROM scan_results s WHERE s.group_id = gid AND s.ok = 0
        AND s.slot > coalesce(good, '') AND s.slot <= ${slot})
    FROM (SELECT g.value AS gid, ${last(1)} AS good, ${last(0)} AS missed
      FROM json_each(${JSON.stringify(ids)}) g)`);
  return new Map(
    rows.map(([id, lastGood, lastMissed, goodSince, missedSince, missedRun]) => [
      id,
      { lastGood, lastMissed, goodSince, missedSince, missedRun: Number(missedRun) },
    ]),
  );
}

/** When the site was set up: its first settings change; null before it. */
async function setUpAt(ctx: QueryContext): Promise<number | null> {
  const row = await ctx.db
    .select({ at: settingsHistory.changedAt })
    .from(settingsHistory)
    .orderBy(asc(settingsHistory.id))
    .limit(1)
    .get();
  return row?.at ?? null;
}

async function groups(ctx: QueryContext, wanted: readonly SourceFacts[]): Promise<SourceGroup[]> {
  const slot = await ctx.board();
  const { timeZone, failingAfterMissed } = await ctx.settings();
  const ids = wanted.map((s) => s.id);
  const counts = slot === null ? new Map<string, Counts>() : await echoCounts(ctx, slot);
  const scanned = slot === null ? new Map<string, Scans>() : await scans(ctx, slot, ids);
  // Switched off at the desk, or out of the list: not read either way.
  const off = new Set(wanted.filter((s) => !s.enabled || !s.listed).map((s) => s.id));
  const began = (await setUpAt(ctx)) ?? ctx.now;

  const status = (id: string): SourceGroup["status"] => {
    const s = scanned.get(id);
    const at = (found: string | null | undefined) =>
      instant(found ? slotStart(found) : began, timeZone);
    const lastScanAt = s?.lastGood ? at(s.lastGood) : null;
    if (off.has(id)) {
      const seen = [s?.lastGood ?? "", s?.lastMissed ?? ""].sort().at(-1);
      return { state: "off", since: at(seen), lastScanAt };
    }
    if (s === undefined || (s.lastGood === null && s.lastMissed === null)) {
      return { state: "not_scanned", since: at(null), lastScanAt: null };
    }
    if (s.missedRun === 0) return { state: "reporting", since: at(s.goodSince), lastScanAt };
    const failing = s.missedRun >= failingAfterMissed;
    return { state: failing ? "failing" : "late", since: at(s.missedSince), lastScanAt };
  };
  return wanted.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    role: s.role,
    category: s.category,
    members: s.members,
    echoesToday: counts.get(s.id)?.today ?? 0,
    echoes14d: counts.get(s.id)?.days14 ?? 0,
    status: status(s.id),
  }));
}

/** The facts of every source: a row of layer 1 or 2 that `syncSources` wrote. */
async function allFacts(ctx: QueryContext): Promise<SourceFacts[]> {
  return (await ctx.sources()).flatMap((r) => (r.facts === null ? [] : [r.facts]));
}

/** The sources the list holds, by layer, then id. */
const listed = async (ctx: QueryContext) => (await allFacts(ctx)).filter((s) => s.listed);

export async function sources(ctx: QueryContext): Promise<SourceList> {
  const list = await groups(ctx, await listed(ctx));
  return {
    lastSlot: await ctx.board(),
    reporting: list.filter((g) => g.status.state === "reporting").length,
    groups: list,
  };
}

/** The source groups that match, for search. */
export const sourcesWhere = async (ctx: QueryContext, match: (s: SourceFacts) => boolean) =>
  groups(ctx, (await listed(ctx)).filter(match));

interface Part {
  topicId: string;
  position: number;
  joinedAt: number;
}

/** The waves the group had an echo in during the last 7 days, and its place among their sources. */
async function partsOf(ctx: QueryContext, slot: string, groupId: string): Promise<Part[]> {
  const rows = await ctx.db.values<[string, number, number]>(sql`
    SELECT topic_id, position, joined FROM (
      SELECT topic_id, group_id, joined,
        row_number() OVER (PARTITION BY topic_id ORDER BY joined, first, group_id) AS position
      FROM (
        SELECT e.topic_id, e.group_id, min(e.first_seen_at) AS joined, min(e.id) AS first
        FROM echoes e WHERE e.first_slot <= ${slot} AND e.topic_id IN (
          SELECT x.topic_id FROM echoes x WHERE x.group_id = ${groupId}
            AND x.first_seen_at >= ${ctx.now - 7 * DAY_MS} AND x.first_slot <= ${slot})
        GROUP BY e.topic_id, e.group_id)
    ) WHERE group_id = ${groupId} ORDER BY joined DESC, topic_id`);
  return rows.map(([topicId, position, joinedAt]) => ({
    topicId,
    position: Number(position),
    joinedAt,
  }));
}

export async function source(ctx: QueryContext, groupId: string): Promise<SourceDetail | null> {
  // Out of the list or not: a link from an old echo is not dead.
  const facts = (await allFacts(ctx)).find((s) => s.id === groupId);
  if (facts === undefined) return null;
  const [group] = await groups(ctx, [facts]);
  if (group === undefined) return null;
  const slot = await ctx.board();
  const detail = { group, memberNames: [...facts.memberNames] };
  if (slot === null) return { ...detail, scans: [], recentEchoes: [], waves: [] };

  const { timeZone, recentScans } = await ctx.settings();
  // The last good ones and the last missed ones, each in the index's order.
  const lastOf = (ok: number) => sql`SELECT * FROM (SELECT s.slot, s.ok FROM ${scanResults} s
    WHERE s.group_id = ${groupId} AND s.ok = ${ok} AND s.slot <= ${slot}
    ORDER BY s.slot DESC LIMIT ${recentScans})`;
  const recent = await ctx.db.values<[string, number]>(sql`
    SELECT slot, ok FROM (${lastOf(1)} UNION ALL ${lastOf(0)}) ORDER BY slot DESC LIMIT ${recentScans}`);
  const { from, to } = dayRange(dayOf(ctx.now, timeZone), timeZone);
  const { rows } = await echoRows(
    ctx,
    sql`e.group_id = ${groupId} AND e.first_seen_at >= ${from} AND e.first_seen_at < ${to}
      AND e.first_slot <= ${slot}`,
  );
  const parts = await partsOf(ctx, slot, groupId);
  const waves = new Map(
    (
      await wavesAt(
        ctx,
        slot,
        parts.map((p) => p.topicId),
      )
    ).map((w) => [w.id, w]),
  );
  return {
    ...detail,
    // A scan is stored as good or missed; none is stored as late.
    scans: recent
      .reverse()
      .map(([at, ok]) => ({ slot: at, result: ok ? ("reported" as const) : ("missed" as const) })),
    recentEchoes: await echoItems(ctx, slot, rows),
    waves: parts.flatMap((p) => {
      const wave = waves.get(p.topicId);
      if (wave === undefined) return [];
      const { position, joinedAt } = p;
      return [{ ...topicRef(wave), position, joinedAt: instant(joinedAt, timeZone) }];
    }),
  };
}
