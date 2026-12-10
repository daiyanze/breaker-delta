/**
 * Removing whole topics (#459, #460): the conditions under which a topic may
 * go, and the statements that remove it. The retention step uses them for
 * emptied topics that never became a wave; the desk uses them to delete
 * topics an editor picks.
 *
 * **Deletable.** Nothing published, audited or redirected depends on the
 * topic: no summary of any status, no change event other than `wave_rising`
 * and `went_flat`, no prediction (so no verdict, evidence or review attempt
 * either), no topic edit naming it on either side, no topic merged into it,
 * and no echo of it cited by a summary (invariants 4 and 5). Corrections and
 * their notes hang off summaries, so they are covered too. The changes step
 * writes `wave_rising` and `went_flat` for any wave, summarized or not
 * (#30), so a wave that formed and went flat with no summary is still
 * deletable (#460); those events go with it. A topic that never became a
 * wave has none.
 *
 * **Never a wave.** The retention step's test (#38): its state is `up` or
 * `flat`, it has a `formed_at`, a `wave_points` row says `up` or `flat`, or
 * it has a `wave_formed` event; any one makes it a wave.
 *
 * **Removal.** The topic's echoes and their `echo_metrics`, its
 * `wave_points`, `topic_aliases`, `wave_rising` / `went_flat` events and
 * `model_jobs` (the summarize queue, ADR 0025), then the topic. The schema has no
 * foreign keys (`docs/schema.md`), so nothing cascades; these are all the
 * rows keyed by the topic or its echoes once the topic is deletable.
 */
import type { Db } from "@bd/db";
import { type SQL, sql } from "drizzle-orm";

/** Ids per statement, passed as one JSON parameter (D1 binds at most 100 values). */
export const PURGE_CHUNK = 500;

/**
 * True when the topic whose id is `id` (an SQL expression) may be deleted.
 * Each list is read once per statement rather than once per topic:
 * `events.topic_id`, `topic_edits.other_topic_id` and `topics.merged_into`
 * have no index (#462 review). Separate `NOT IN`s, not one `UNION`: D1
 * refuses a compound SELECT of more than 5 terms (`docs/lessons.md`).
 */
export function deletable(id: SQL): SQL {
  return sql`(${id} NOT IN (SELECT topic_id FROM summaries)
    AND ${id} NOT IN (SELECT topic_id FROM events
      WHERE type NOT IN ('wave_rising', 'went_flat'))
    AND ${id} NOT IN (SELECT topic_id FROM predictions)
    AND ${id} NOT IN (SELECT topic_id FROM topic_edits
      UNION SELECT other_topic_id FROM topic_edits WHERE other_topic_id IS NOT NULL)
    AND ${id} NOT IN (SELECT merged_into FROM topics WHERE merged_into IS NOT NULL)
    AND ${id} NOT IN (SELECT c.topic_id FROM summary_evidence se JOIN echoes c ON c.id = se.echo_id
      WHERE c.topic_id IS NOT NULL))`;
}

/** True when the topic whose id is `id` (an SQL expression) was never a wave. */
export function neverWave(id: SQL): SQL {
  return sql`(${id} NOT IN (
    SELECT id FROM topics WHERE state IN ('up', 'flat') OR formed_at IS NOT NULL
    UNION SELECT topic_id FROM wave_points WHERE state IN ('up', 'flat')
    UNION SELECT topic_id FROM events WHERE type = 'wave_formed'))`;
}

/**
 * The statements that remove these topics and every row keyed by them or
 * their echoes, in chunks. Send them in one batch: a topic and its rows go
 * together. The topic rows go first, each checked against `deletable` again
 * (so a topic that gained a summary or an edit since it was picked is left
 * whole) and against `guard` when given (the desk's: no run in progress);
 * the other statements then remove the rows of the ids whose topic is gone.
 * One check per chunk, not one per statement (#463 review).
 */
export function purgeTopicStatements(db: Db, ids: readonly string[], guard: SQL = sql`1 = 1`) {
  const out = [];
  for (let i = 0; i < ids.length; i += PURGE_CHUNK) {
    const part = JSON.stringify(ids.slice(i, i + PURGE_CHUNK));
    const gone = sql`(SELECT value FROM json_each(${part})
      WHERE value NOT IN (SELECT id FROM topics))`;
    out.push(
      db.run(sql`DELETE FROM topics WHERE id IN (SELECT value FROM json_each(${part}) j
        WHERE ${deletable(sql.raw("j.value"))} AND ${guard})`),
      db.run(sql`DELETE FROM echo_metrics
        WHERE echo_id IN (SELECT id FROM echoes WHERE topic_id IN ${gone})`),
      db.run(sql`DELETE FROM wave_points WHERE topic_id IN ${gone}`),
      db.run(sql`DELETE FROM topic_aliases WHERE topic_id IN ${gone}`),
      db.run(sql`DELETE FROM events WHERE topic_id IN ${gone}
        AND type IN ('wave_rising', 'went_flat')`),
      // Its summarize jobs (ADR 0025): none is `used`, since a used job
      // means a summary; the rest would only point at a topic that is gone.
      db.run(sql`DELETE FROM model_jobs WHERE topic_id IN ${gone}`),
      db.run(sql`DELETE FROM echoes WHERE topic_id IN ${gone}`),
    );
  }
  return out;
}
