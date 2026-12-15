/**
 * Echo items: stored rows, with their own URL and their source's name from
 * code (invariant 2). An echo is in a wave when its topic is up at the run
 * asked for.
 */
import type { EchoItem } from "@bd/contracts";
import { type echoes as echoTable, wavePoints } from "@bd/db";
import { and, eq, type SQL, sql } from "drizzle-orm";
import { among, type QueryContext } from "./context.ts";
import { echoImage, hiddenImages } from "./images.ts";
import { instant } from "./time.ts";
import { type Wave, wavesAt } from "./waves.ts";

export type EchoRow = Pick<
  typeof echoTable.$inferSelect,
  | "id"
  | "groupId"
  | "url"
  | "title"
  | "lang"
  | "firstSeenAt"
  | "topicId"
  | "imageUrl"
  | "imageWidth"
  | "imageHeight"
>;

/** The echoes that match, newest first, and how many there are in all. */
export async function echoRows(
  ctx: QueryContext,
  where: SQL,
  limit?: number,
): Promise<{ total: number; rows: EchoRow[] }> {
  type Row = [
    string,
    string,
    string,
    string,
    string,
    number,
    string | null,
    string | null,
    number | null,
    number | null,
  ];
  const rows = await ctx.db.values<Row>(sql`
    SELECT e.id, e.group_id, e.url, e.title, e.lang, e.first_seen_at, e.topic_id,
      e.image_url, e.image_width, e.image_height
    FROM echoes e WHERE ${where} ORDER BY e.first_seen_at DESC, e.id DESC
    ${limit === undefined ? sql`` : sql`LIMIT ${limit}`}`);
  const found = rows.map(
    ([id, groupId, url, title, lang, firstSeenAt, topicId, imageUrl, imageWidth, imageHeight]) => ({
      id,
      groupId,
      url,
      title,
      lang,
      firstSeenAt,
      topicId,
      imageUrl,
      imageWidth,
      imageHeight,
    }),
  );
  if (limit === undefined || found.length < limit) return { total: found.length, rows: found };
  const [count] = await ctx.db.values<[number]>(sql`SELECT count(*) FROM echoes e WHERE ${where}`);
  return { total: count?.[0] ?? found.length, rows: found };
}

/** A fetch group's name: its row's in `source_groups`, listed or not, else its id. */
export async function groupNames(ctx: QueryContext): Promise<(id: string) => string> {
  const names = new Map((await ctx.sources()).map((r) => [r.id, r.name]));
  return (id) => names.get(id) || id;
}

/** Rows as read-model items, each with the up wave it belongs to at `slot`. */
export async function echoItems(
  ctx: QueryContext,
  slot: string,
  rows: readonly EchoRow[],
): Promise<EchoItem[]> {
  if (rows.length === 0) return [];
  const settings = await ctx.settings();
  const { timeZone } = settings;
  const topicIds = [...new Set(rows.flatMap((r) => (r.topicId === null ? [] : [r.topicId])))];
  const hidden = settings.newsImages ? await hiddenImages(ctx, topicIds) : new Set<string>();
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
      image: r.topicId !== null && hidden.has(r.topicId) ? null : echoImage(r, settings),
    };
  });
}
