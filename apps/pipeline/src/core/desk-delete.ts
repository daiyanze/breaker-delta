/**
 * Deleting topics from the desk (#460): topics that were never summarized,
 * picked by id or by a filter. What may go, and the rows that go with it,
 * are `purge.ts`; the retention step uses the same conditions for emptied
 * topics.
 *
 * - **Which.** A deletable topic (not merged away). A filter takes topics
 *   with no activity in `quietDays` (the latest of the topic's creation, its
 *   echoes' first sightings and their heat records), of a kind (`echo`:
 *   never a wave; `wave`: formed, no summary; `both`), and with `groupId`,
 *   only those every echo of which is that group's. Longest quiet first.
 * - **How many.** At most `deskDeleteTopicsMax` per deletion (invariant 9):
 *   a choice by id over it is refused, a filter over it deletes that many
 *   and says how many still match.
 * - **When.** Not while a run holds its lease: the run could be assigning
 *   echoes to these topics. Every delete and the audit row hold that check
 *   in the same batch, so a run that starts in between leaves everything.
 * - **Audit.** One `topics_deleted` row in the batch: the choice, the topic
 *   ids and the echo count (ids and counts only, never titles).
 * - **Site.** Then the site's cached pages for those topics are purged; a
 *   deleted wave leaves the board, earlier editions and the changes page.
 *
 * An echo a source still lists is created again at the next scan, as a new
 * echo with no topic, as after retention (#38).
 */
import { slotId } from "@bd/core";
import type { Db } from "@bd/db";
import type {
  Clock,
  DeskDeletable,
  DeskDeletableList,
  DeskDeleteChoice,
  DeskDeleteResult,
  DeskEditor,
  SiteCache,
} from "@bd/ports";
import { type SQL, sql } from "drizzle-orm";
import { deletable, neverWave, purgeTopicStatements } from "./purge.ts";
import { peekSettings } from "./settings.ts";

/** Deletable topics `findDeletable` names at most; the total counts them all. */
export const DESK_DELETABLE_SHOWN = 50;

const DAY = 86_400_000;
const MAX_ID = 64;
const MAX_QUIET_DAYS = 3650;

const T_ID = sql.raw("t.id");

/** The latest of the topic's creation, its echoes' first sightings and their heat records. */
const ACTIVITY = sql.raw(`max(t.created_at,
  coalesce((SELECT max(e.first_seen_at) FROM echoes e WHERE e.topic_id = t.id), 0),
  coalesce((SELECT max(m.seen_at) FROM echoes e JOIN echo_metrics m ON m.echo_id = e.id
    WHERE e.topic_id = t.id), 0))`);

const ECHOES = sql.raw("(SELECT count(*) FROM echoes e WHERE e.topic_id = t.id)");

/** A run holds its lease now. */
const running = (nowMs: number) =>
  sql`EXISTS (SELECT 1 FROM runs WHERE status = 'running' AND lease_until > ${nowMs})`;

/** The choice checked: its ids, or its filter's condition; null when malformed. */
function condition(choice: unknown, nowMs: number, max: number): SQL | null {
  if (choice === null || typeof choice !== "object") return null;
  const base = sql`t.merged_into IS NULL AND ${deletable(T_ID)}`;
  if ("topicIds" in choice) {
    const ids = (choice as { topicIds: unknown }).topicIds;
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > max) return null;
    if (!ids.every((id) => typeof id === "string" && id !== "" && id.length <= MAX_ID)) {
      return null;
    }
    return sql`${base} AND t.id IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`;
  }
  if (!("filter" in choice)) return null;
  const f = (choice as { filter: unknown }).filter;
  if (f === null || typeof f !== "object") return null;
  const { quietDays, kind, groupId } = f as Record<string, unknown>;
  if (!Number.isSafeInteger(quietDays) || (quietDays as number) < 1) return null;
  if ((quietDays as number) > MAX_QUIET_DAYS) return null;
  if (kind !== "echo" && kind !== "wave" && kind !== "both") return null;
  if (groupId !== undefined && (typeof groupId !== "string" || groupId === "")) return null;
  const cutoff = nowMs - (quietDays as number) * DAY;
  const byKind =
    kind === "echo"
      ? sql` AND ${neverWave(T_ID)}`
      : kind === "wave"
        ? sql` AND NOT ${neverWave(T_ID)}`
        : sql``;
  const byGroup =
    groupId === undefined
      ? sql``
      : sql` AND EXISTS (SELECT 1 FROM echoes e WHERE e.topic_id = t.id)
          AND NOT EXISTS (SELECT 1 FROM echoes e WHERE e.topic_id = t.id AND e.group_id <> ${groupId})`;
  return sql`${base} AND ${ACTIVITY} < ${cutoff}${byKind}${byGroup}`;
}

const NONE: DeskDeletableList = { topics: [], total: 0, echoes: 0 };

export async function findDeletable(
  db: Db,
  nowMs: number,
  choice: DeskDeleteChoice,
): Promise<DeskDeletableList> {
  const settings = await peekSettings(db);
  const where = condition(choice, nowMs, settings.deskDeleteTopicsMax);
  if (where === null) return NONE;
  const [totals] = await db.values<[number, number]>(
    sql`SELECT count(*), coalesce(sum(${ECHOES}), 0) FROM topics t WHERE ${where}`,
  );
  const rows = await db.values<[string, string, string, number, number, number]>(
    sql`SELECT t.id, t.slug, t.name, NOT ${neverWave(T_ID)}, ${ECHOES}, ${ACTIVITY} AS seen
      FROM topics t WHERE ${where} ORDER BY seen, t.id LIMIT ${DESK_DELETABLE_SHOWN}`,
  );
  return {
    topics: rows.map(
      ([id, slug, name, wave, echoCount, lastSeenAt]): DeskDeletable => ({
        id,
        slug,
        name,
        wave: Number(wave) === 1,
        echoCount: Number(echoCount),
        lastSeenAt: Number(lastSeenAt),
      }),
    ),
    total: Number(totals?.[0] ?? 0),
    echoes: Number(totals?.[1] ?? 0),
  };
}

export async function deleteTopics(
  db: Db,
  clock: Clock,
  site: SiteCache,
  editor: DeskEditor,
  choice: DeskDeleteChoice,
): Promise<DeskDeleteResult> {
  const nowMs = clock.now();
  const settings = await peekSettings(db);
  const max = settings.deskDeleteTopicsMax;
  const where = condition(choice, nowMs, max);
  if (where === null) return { kind: "invalid" };
  const [busy] = await db.values<[number]>(sql`SELECT ${running(nowMs)}`);
  if (Number(busy?.[0]) === 1) return { kind: "running" };

  const [counted] = await db.values<[number]>(sql`SELECT count(*) FROM topics t WHERE ${where}`);
  const matched = Number(counted?.[0] ?? 0);
  const picked = await db.values<[string, number]>(
    sql`SELECT t.id, ${ACTIVITY} AS seen FROM topics t WHERE ${where}
      ORDER BY seen, t.id LIMIT ${max}`,
  );
  const ids = picked.map(([id]) => id);
  if (ids.length === 0) return { kind: "none" };
  const list = JSON.stringify(ids);
  const echoesIn = async () => {
    const [row] = await db.values<[number]>(
      sql`SELECT count(*) FROM echoes WHERE topic_id IN (SELECT value FROM json_each(${list}))`,
    );
    return Number(row?.[0] ?? 0);
  };
  const echoesBefore = await echoesIn();

  const request = crypto.randomUUID();
  const detail = JSON.stringify({
    request,
    choice: "filter" in choice ? { filter: choice.filter } : { topicIds: ids.length },
    topicIds: ids,
    echoes: echoesBefore,
  });
  const free = sql`NOT ${running(nowMs)}`;
  await db.batch([
    db.run(sql`INSERT INTO desk_audit (editor, method, action, detail, at)
      SELECT ${editor.id}, ${editor.method}, 'topics_deleted', ${detail}, ${nowMs} WHERE ${free}`),
    ...purgeTopicStatements(db, ids, free),
  ]);
  const [audited] = await db.values<[number]>(
    sql`SELECT count(*) FROM desk_audit WHERE action = 'topics_deleted'
      AND json_extract(detail, '$.request') = ${request}`,
  );
  if (Number(audited?.[0]) === 0) return { kind: "running" };

  const [left] = await db.values<[number]>(
    sql`SELECT count(*) FROM topics WHERE id IN (SELECT value FROM json_each(${list}))`,
  );
  const topics = ids.length - Number(left?.[0] ?? 0);
  const echoes = echoesBefore - (await echoesIn());
  let purged = true;
  try {
    await site.purge({ slot: slotId(nowMs, settings.runIntervalMinutes), topicIds: ids });
  } catch {
    purged = false;
  }
  return { kind: "ok", topics, echoes, more: Math.max(0, matched - topics), purged };
}

export function createDeskDelete(db: Db, clock: Clock, site: SiteCache) {
  return {
    findDeletable: (choice: DeskDeleteChoice) => findDeletable(db, clock.now(), choice),
    deleteTopics: (editor: DeskEditor, choice: DeskDeleteChoice) =>
      deleteTopics(db, clock, site, editor, choice),
  };
}
