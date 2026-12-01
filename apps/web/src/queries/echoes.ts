/**
 * Echo items: stored rows, with their own URL and their source's name from
 * code (invariant 2). An echo is in a wave when its topic is up at the run
 * asked for.
 */
import type { Echoes, EchoItem } from "@bd/contracts";
import { type echoes as echoTable, sourceGroups, wavePoints } from "@bd/db";
import { and, asc, eq, type SQL, sql } from "drizzle-orm";
import { among, type QueryContext } from "./context.ts";
import { dayOf, dayRange, instant } from "./time.ts";
import { type Wave, wavesAt } from "./waves.ts";

export type EchoRow = Pick<
  typeof echoTable.$inferSelect,
  "id" | "groupId" | "url" | "title" | "lang" | "firstSeenAt" | "topicId"
>;

/** `e` is the echoes row; the board's echoes of `[from, to)`. */
const seenIn = (slot: string, from: number, to: number) => sql`e.first_slot <= ${slot}
  AND e.first_seen_at >= ${from} AND e.first_seen_at < ${to}`;

const inWave = (slot: string) => sql`EXISTS (SELECT 1 FROM wave_points p
  WHERE p.slot = ${slot} AND p.topic_id = e.topic_id AND p.state = 'up')`;

/** Its topic has no echo from another fetch group (invariant 3), as of `slot`. */
const oneSource = (slot: string) => sql`NOT EXISTS (SELECT 1 FROM echoes o
  WHERE o.topic_id = e.topic_id AND o.group_id <> e.group_id AND o.first_slot <= ${slot})`;

/** The echoes that match, newest first, and how many there are in all. */
export async function echoRows(
  ctx: QueryContext,
  where: SQL,
  limit?: number,
): Promise<{ total: number; rows: EchoRow[] }> {
  type Row = [string, string, string, string, string, number, string | null];
  const rows = await ctx.db.values<Row>(sql`
    SELECT e.id, e.group_id, e.url, e.title, e.lang, e.first_seen_at, e.topic_id
    FROM echoes e WHERE ${where} ORDER BY e.first_seen_at DESC, e.id DESC
    ${limit === undefined ? sql`` : sql`LIMIT ${limit}`}`);
  const found = rows.map(([id, groupId, url, title, lang, firstSeenAt, topicId]) => ({
    id,
    groupId,
    url,
    title,
    lang,
    firstSeenAt,
    topicId,
  }));
  if (limit === undefined || found.length < limit) return { total: found.length, rows: found };
  const [count] = await ctx.db.values<[number]>(sql`SELECT count(*) FROM echoes e WHERE ${where}`);
  return { total: count?.[0] ?? found.length, rows: found };
}

/** A fetch group's name: the source list's, else the table's, else its id. */
export async function groupNames(ctx: QueryContext): Promise<(id: string) => string> {
  const rows = await ctx.db
    .select({ id: sourceGroups.id, name: sourceGroups.name })
    .from(sourceGroups)
    .orderBy(asc(sourceGroups.id));
  const names = new Map(rows.map((r) => [r.id, r.name]));
  for (const s of ctx.site.sources) names.set(s.id, s.name);
  return (id) => names.get(id) || id;
}

/** Rows as read-model items, each with the up wave it belongs to at `slot`. */
export async function echoItems(
  ctx: QueryContext,
  slot: string,
  rows: readonly EchoRow[],
): Promise<EchoItem[]> {
  if (rows.length === 0) return [];
  const { timeZone } = await ctx.settings();
  const topicIds = [...new Set(rows.flatMap((r) => (r.topicId === null ? [] : [r.topicId])))];
  const up = await ctx.db
    .select({ id: wavePoints.topicId })
    .from(wavePoints)
    .where(
      and(
        eq(wavePoints.slot, slot),
        eq(wavePoints.state, "up"),
        sql`${wavePoints.topicId} IN ${among(topicIds)}`,
      ),
    );
  const waves = new Map(
    (
      await wavesAt(
        ctx,
        slot,
        up.map((u) => u.id),
      )
    ).map((w): [string, Wave] => [w.id, w]),
  );
  const nameOf = await groupNames(ctx);
  return rows.map((r) => {
    const wave = r.topicId === null ? undefined : waves.get(r.topicId);
    return {
      id: r.id,
      groupId: r.groupId,
      groupName: nameOf(r.groupId),
      url: r.url,
      title: { lang: r.lang, text: r.title },
      firstSeenAt: instant(r.firstSeenAt, timeZone),
      wave:
        wave === undefined
          ? null
          : { slug: wave.slug, shortTitles: wave.shortTitles, height: wave.height },
    };
  });
}

/** An edition's classifieds: its day's echoes with one source so far. */
export async function classifieds(ctx: QueryContext, slot: string, at: number) {
  const { timeZone, classifiedsShown } = await ctx.settings();
  const { from, to } = dayRange(dayOf(at, timeZone), timeZone);
  const where = sql`${seenIn(slot, from, to)} AND ${oneSource(slot)} AND NOT ${inWave(slot)}`;
  const { total, rows } = await echoRows(ctx, where, classifiedsShown);
  return { total, items: await echoItems(ctx, slot, rows) };
}

/** Today's echoes, by the site's day. */
export async function echoes(ctx: QueryContext, opts: { limit?: number } = {}): Promise<Echoes> {
  const { timeZone } = await ctx.settings();
  const day = dayOf(ctx.now, timeZone);
  const slot = await ctx.board();
  if (slot === null) {
    return { day, total: 0, single: { total: 0, items: [] }, inWave: { total: 0, items: [] } };
  }
  const { from, to } = dayRange(day, timeZone);
  const list = async (where: SQL) => {
    const { total, rows } = await echoRows(ctx, where, opts.limit);
    return { total, items: await echoItems(ctx, slot, rows) };
  };
  const single = await list(sql`${seenIn(slot, from, to)} AND NOT ${inWave(slot)}`);
  const waved = await list(sql`${seenIn(slot, from, to)} AND ${inWave(slot)}`);
  return { day, total: single.total + waved.total, single, inWave: waved };
}
