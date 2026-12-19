/**
 * Waves as of one run: the row every page names a topic by. State, height,
 * rank and counts are the stored `wave_points` of `@bd/core`'s rules; the
 * 24-hour change is `change24h` of `@bd/core` over the same base point the
 * changes step uses (`apps/pipeline/src/core/changes.ts`).
 */
import type { LocalizedText, OriginalText, TopicRef } from "@bd/contracts";
import { change24h, slotId, slotStart } from "@bd/core";
import {
  corrections,
  echoes,
  summaries,
  summaryEvidence,
  summaryTexts,
  topics,
  wavePoints,
} from "@bd/db";
import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import { among, DAY_MS, inSite, type QueryContext } from "./context.ts";
import { headlineText } from "./headline.ts";

/** A topic's names. Short titles have no column yet (#44), so there are none. */
export interface Names {
  headlines: LocalizedText[];
  shortTitles: LocalizedText[];
  sourceHeadline: OriginalText;
}

export interface Wave extends Names {
  id: string;
  slug: string;
  state: "up" | "flat";
  height: number;
  /** Null when it is flat. */
  rank: number | null;
  change24h: number | null;
  sourceCount: number;
  echoCount: number;
  formedAt: number;
  wentFlatAt: number | null;
  /** The topic's category key (#655), or null. */
  category: string | null;
}

/** Whether a summary has been withdrawn; `summaries` is the outer row. */
export const withdrawn = sql<number>`EXISTS (SELECT 1 FROM ${corrections} w
  WHERE w.summary_id = summaries.id AND w.kind = 'withdrawal')`;

/**
 * Whether none of a summary's words may be shown, as of `slot`; `summaries`
 * is the outer row. It was withdrawn, or it cites no echo its topic still
 * has: an edit moved them all away, so it rests on nothing (invariant 2). A
 * topic that was merged away is not judged by the second rule: it has no
 * page, and its echoes went with the merge.
 */
export const withheld = (slot: string) => sql<number>`(${withdrawn}
  OR (EXISTS (SELECT 1 FROM ${topics} h WHERE h.id = summaries.topic_id AND h.merged_into IS NULL)
    AND NOT EXISTS (SELECT 1 FROM ${summaryEvidence} v JOIN ${echoes} c ON c.id = v.echo_id
      WHERE v.summary_id = summaries.id AND c.topic_id = summaries.topic_id
        AND c.first_slot <= ${slot})))`;

/** The summaries row is its topic's latest published version as of `slot`. */
export const latestVersion = (slot: string) => sql`summaries.status = 'published'
  AND summaries.version = (SELECT MAX(x.version) FROM summaries x
    WHERE x.topic_id = summaries.topic_id AND x.status = 'published' AND x.slot <= ${slot})`;

/**
 * The source's own headline of each topic: the title of its first echo. A
 * topic whose echoes have all moved away is named by the first of the echoes
 * an edit moved out of it, else by the first its summaries cite. A split
 * moves them out of the topic it leaves in place (`topic_id`); a merge or a
 * reassignment, out of the other one (`docs/schema.md`).
 *
 * Within each of those, a title with a link in it comes last: it is mostly
 * a social post with its link pasted in, and another source's headline names
 * the same thing better. The title shown is `headlineText`'s: links out,
 * at most `HEADLINE_MAX` characters.
 */
async function sourceHeadlines(ctx: QueryContext, slot: string, ids: readonly string[]) {
  const rows = await ctx.db.values<[string, string, string]>(sql`
    SELECT topic_id, lang, title FROM (
      SELECT *, row_number() OVER (PARTITION BY topic_id ORDER BY pick, linked, seen, id) AS n FROM (
        SELECT *, (instr(lower(title), 'http://') > 0 OR instr(lower(title), 'https://') > 0
          OR instr(lower(title), 'www.') > 0) AS linked FROM (
        SELECT e.topic_id, 0 AS pick, e.first_seen_at AS seen, e.id, e.lang, e.title
          FROM echoes e WHERE e.topic_id IN ${among(ids)} AND e.first_slot <= ${slot}
        UNION ALL
        SELECT CASE t.kind WHEN 'split' THEN t.topic_id ELSE t.other_topic_id END AS moved_from,
          1, e.first_seen_at, e.id, e.lang, e.title
          FROM topic_edits t JOIN echoes e ON e.id = t.echo_id
          WHERE moved_from IN ${among(ids)}
        UNION ALL
        SELECT s.topic_id, 2, e.first_seen_at, e.id, e.lang, e.title
          FROM summaries s JOIN summary_evidence v ON v.summary_id = s.id
          JOIN echoes e ON e.id = v.echo_id
          WHERE s.topic_id IN ${among(ids)} AND s.slot <= ${slot}
      )) WHERE title <> ''
    ) WHERE n = 1`);
  return new Map(
    rows.map(([id, lang, text]): [string, OriginalText] => [
      id,
      { lang, text: headlineText(text) },
    ]),
  );
}

/** The latest version's titles per topic; none when that version is withheld (#311, #312). */
async function headlines(ctx: QueryContext, slot: string, ids: readonly string[]) {
  const { languages } = await ctx.settings();
  const rows = await ctx.db
    .select({
      topicId: summaries.topicId,
      lang: summaryTexts.lang,
      text: summaryTexts.title,
      withheld: withheld(slot),
    })
    .from(summaries)
    .innerJoin(summaryTexts, eq(summaryTexts.summaryId, summaries.id))
    .where(and(sql`${summaries.topicId} IN ${among(ids)}`, latestVersion(slot)));
  const byTopic = new Map<string, { lang: string; text: string }[]>();
  for (const { topicId, lang, text, withheld } of rows) {
    if (withheld) continue;
    byTopic.set(topicId, [...(byTopic.get(topicId) ?? []), { lang, text }]);
  }
  return new Map([...byTopic].map(([id, texts]) => [id, inSite(texts, languages)]));
}

/**
 * The topics' names as of `slot`. A topic with no echo left to name it is
 * not in the result: the model's proposed name is never shown.
 */
export async function namesOf(
  ctx: QueryContext,
  slot: string,
  ids: readonly string[],
): Promise<Map<string, Names>> {
  if (ids.length === 0) return new Map();
  const sources = await sourceHeadlines(ctx, slot, ids);
  const models = await headlines(ctx, slot, ids);
  return new Map(
    [...sources].map(([id, sourceHeadline]) => [
      id,
      { headlines: models.get(id) ?? [], shortTitles: [], sourceHeadline },
    ]),
  );
}

/**
 * A wave at a run has at least one echo, so one source: the contract's
 * counts are positive. The compute step keeps a wave up after edits moved
 * all its echoes away, with counts of 0, until it is calm.
 */
export const hasEchoes = sql`wave_points.source_count > 0 AND wave_points.echo_count > 0`;

/**
 * The waves as of `slot`. `up`: every wave that was up at that run, by rank.
 * A list of ids: those topics that were ever a wave by then, each at its
 * latest point, by id.
 */
export async function wavesAt(
  ctx: QueryContext,
  slot: string,
  which: "up" | readonly string[],
): Promise<Wave[]> {
  if (which !== "up" && which.length === 0) return [];
  const cut = slotId(slotStart(slot) - DAY_MS, 1);
  // Not `${wavePoints.slot}`: inside a subquery drizzle's column names need
  // the outer table spelled out (see changes.ts in the pipeline).
  const rows = await ctx.db
    .select({
      id: topics.id,
      slug: topics.slug,
      category: topics.category,
      formedAt: topics.formedAt,
      wentFlatAt: topics.wentFlatAt,
      slot: wavePoints.slot,
      state: wavePoints.state,
      height: wavePoints.height,
      rank: wavePoints.rank,
      sourceCount: wavePoints.sourceCount,
      echoCount: wavePoints.echoCount,
      base: sql<number | null>`(SELECT CASE WHEN b.state = 'up' THEN b.height END
        FROM wave_points b WHERE b.topic_id = topics.id AND b.slot <= ${cut}
        ORDER BY b.slot DESC LIMIT 1)`,
    })
    .from(topics)
    .innerJoin(wavePoints, eq(wavePoints.topicId, topics.id))
    .where(
      and(
        isNotNull(topics.formedAt),
        which === "up"
          ? sql`wave_points.slot = ${slot} AND wave_points.state = 'up'`
          : sql`topics.id IN ${among(which)} AND wave_points.state <> 'echo'
              AND wave_points.slot = (SELECT MAX(p.slot) FROM wave_points p
                WHERE p.topic_id = topics.id AND p.slot <= ${slot})`,
        hasEchoes,
      ),
    )
    .orderBy(...(which === "up" ? [asc(wavePoints.rank)] : []), asc(topics.id));
  const names = await namesOf(
    ctx,
    slot,
    rows.map((r) => r.id),
  );
  const out: Wave[] = [];
  for (const r of rows) {
    const name = names.get(r.id);
    if (name === undefined || r.formedAt === null || r.state === "echo") continue;
    const up = r.state === "up";
    out.push({
      ...name,
      id: r.id,
      slug: r.slug,
      state: r.state,
      height: r.height,
      rank: up ? r.rank : null,
      change24h: up ? change24h(r.height, r.base) : null,
      sourceCount: r.sourceCount,
      echoCount: r.echoCount,
      formedAt: r.formedAt,
      category: r.category,
      // A flat wave's last point is the one that turned it flat; a run still
      // going may already have brought the topic's own row back up.
      wentFlatAt: up ? null : (r.wentFlatAt ?? slotStart(r.slot)),
    });
  }
  return out;
}

export const topicRef = (w: Wave): TopicRef => ({
  slug: w.slug,
  headlines: w.headlines,
  shortTitles: w.shortTitles,
  sourceHeadline: w.sourceHeadline,
  state: w.state,
  height: w.height,
  change24h: w.change24h,
});

/** Each merged-away topic's survivor, by id: the end of its chain of merges. */
export async function survivors(ctx: QueryContext): Promise<Map<string, string>> {
  const rows = await ctx.db
    .select({ id: topics.id, into: topics.mergedInto })
    .from(topics)
    .where(isNotNull(topics.mergedInto));
  const into = new Map(rows.flatMap((r) => (r.into === null ? [] : [[r.id, r.into] as const])));
  const end = (id: string) => {
    const seen = new Set<string>();
    let at = id;
    for (let next = into.get(at); next !== undefined && !seen.has(at); next = into.get(at)) {
      seen.add(at);
      at = next;
    }
    return at;
  };
  return new Map([...into.keys()].map((id) => [id, end(id)]));
}

export interface Peak {
  height: number;
  at: number;
}

/** Each topic's highest point as a wave, by `slot`; the first of equal ones. */
export async function peaksOf(
  ctx: QueryContext,
  slot: string,
  ids: readonly string[],
): Promise<Map<string, Peak>> {
  if (ids.length === 0) return new Map();
  const rows = await ctx.db.values<[string, number, string]>(sql`
    SELECT topic_id, height, slot FROM (
      SELECT topic_id, height, slot,
        row_number() OVER (PARTITION BY topic_id ORDER BY height DESC, slot) AS n
      FROM wave_points WHERE topic_id IN ${among(ids)} AND state <> 'echo' AND slot <= ${slot}
    ) WHERE n = 1`);
  return new Map(rows.map(([id, height, at]) => [id, { height, at: slotStart(at) }]));
}
