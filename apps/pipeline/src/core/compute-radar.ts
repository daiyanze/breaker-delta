/**
 * The compute step after the switch (`waveAlgorithm: radar`, ADR 0038,
 * section 6): radar decides. `writeEvents` evaluates every live topic and
 * writes `event_points`; this module then writes what v2's readers still
 * read from radar's results, so nothing that reads them breaks:
 *
 * - **`wave_points`**, for every topic whose `event_points` row was written:
 *   `state` is radar's mapped to v2's (`v2State`: `wave` -> `up`, an `ebb`
 *   or `closed` wave -> `flat`, the rest -> `echo`), `height` is radar's
 *   heat, `rank` the heat rank among waves (`rankWaves`, radar's digest
 *   order), `source_count` radar's participants, `echo_count` radar's
 *   observations (off-scope echoes left out), `new_participants` radar's
 *   momentum for a wave.
 * - **`topics`**: `state` as above; `formed_at` the time radar first made
 *   it a wave (`waveAt`), `went_flat_at` the slot's start when it first
 *   leaves the board, kept after.
 * - A topic still `up` that radar no longer evaluates (closed or never
 *   live in radar, as at the switch) gets a point in its mapped state from
 *   `topics.event_state`, so it leaves the board through the changes step
 *   like any other.
 *
 * Every number is radar's; this module maps and writes. A retried slot
 * writes the same rows: radar's inputs are stored rows (`events.ts`).
 */
import type { Settings } from "@bd/contracts";
import { rankWaves, slotStart, v2State } from "@bd/core";
import { type Db, topics } from "@bd/db";
import { eq, sql } from "drizzle-orm";
import type { ComputeOutput } from "./compute.ts";
import { type EventState, writeEvents } from "./events.ts";

const CHUNK = 500;
function chunks<T>(rows: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += CHUNK) out.push(rows.slice(i, i + CHUNK));
  return out;
}

interface Point {
  topicId: string;
  state: "echo" | "up" | "flat";
  height: number;
  rank: number | null;
  sourceCount: number;
  echoCount: number;
  newParticipants: number | null;
}

/**
 * Topics still `up` that radar did not evaluate in this slot, or that a
 * first attempt of the slot already gave a point as such (so a retry
 * writes the same), with their event state.
 */
async function strandedWaves(db: Db, slot: string, evaluated: ReadonlySet<string>) {
  const rows = await db.values<[string, string, string | null, number | null, number | null]>(sql`
    SELECT t.id, t.state, t.event_state, t.formed_at, t.went_flat_at FROM topics t
    WHERE t.merged_into IS NULL AND t.imported_from IS NULL
      AND (t.state = 'up' OR EXISTS (SELECT 1 FROM wave_points w
        WHERE w.slot = ${slot} AND w.topic_id = t.id))
    ORDER BY t.id`);
  return rows.filter(([id]) => !evaluated.has(id));
}

export async function computeRadar(
  db: Db,
  slot: string,
  settings: Settings,
  opts: { ignoreSourceDates?: boolean },
): Promise<ComputeOutput> {
  const nowMs = slotStart(slot);
  const { output, results, written } = await writeEvents(db, slot, settings, opts);
  const ids = results.map((r) => r.row.topicId);
  const before = new Map<
    string,
    { state: string; formedAt: number | null; wentFlatAt: number | null }
  >();
  for (const part of chunks(ids)) {
    const rows = await db.values<[string, string, number | null, number | null]>(sql`
      SELECT id, state, formed_at, went_flat_at FROM topics
      WHERE id IN (SELECT value FROM json_each(${JSON.stringify(part)}))`);
    for (const [id, state, formedAt, wentFlatAt] of rows)
      before.set(id, { state, formedAt, wentFlatAt });
  }

  const ranked = rankWaves(
    results.map((r) => ({ event: r.row.topicId, state: r.row.state, heat: r.row.heat })),
  );
  const rank = new Map(ranked.map((e, i) => [e.event, i + 1]));
  const points: Point[] = results
    .filter((r) => written.has(r.row.topicId))
    .map((r) => ({
      topicId: r.row.topicId,
      state: v2State(r.row.state, r.row.waveAt),
      height: r.row.heat,
      rank: rank.get(r.row.topicId) ?? null,
      sourceCount: r.row.participants,
      echoCount: r.echoes,
      newParticipants: r.row.state === "wave" ? r.row.momentum : null,
    }));

  type Next = {
    id: string;
    state: "echo" | "up" | "flat";
    formedAt: number | null;
    wentFlatAt: number | null;
  };
  const next: Next[] = results.map((r) => {
    const was = before.get(r.row.topicId);
    const state = v2State(r.row.state, r.row.waveAt);
    // The first time it leaves the board; kept after (ADR 0038, section 6).
    const wentFlatAt = was?.wentFlatAt ?? (state === "flat" ? nowMs : null);
    return { id: r.row.topicId, state, formedAt: r.row.waveAt, wentFlatAt };
  });

  const evaluated = new Set(ids);
  for (const [id, stored, eventState, formedAt, wentFlatAt] of await strandedWaves(
    db,
    slot,
    evaluated,
  )) {
    const state = v2State((eventState ?? "echo") as EventState, formedAt);
    points.push({
      topicId: id,
      state,
      height: 0,
      rank: null,
      sourceCount: 0,
      echoCount: 0,
      newParticipants: null,
    });
    next.push({ id, state, formedAt, wentFlatAt: wentFlatAt ?? (state === "flat" ? nowMs : null) });
    before.set(id, { state: stored, formedAt, wentFlatAt });
  }

  const changed = next.filter((n) => {
    const was = before.get(n.id);
    return (
      was === undefined ||
      was.state !== n.state ||
      was.formedAt !== n.formedAt ||
      was.wentFlatAt !== n.wentFlatAt
    );
  });
  const writes = [
    ...chunks(points).map((part) =>
      db.run(sql`INSERT INTO wave_points
          (slot, topic_id, state, height, rank, source_count, echo_count, new_participants)
        SELECT ${slot}, json_extract(value, '$.topicId'), json_extract(value, '$.state'),
          json_extract(value, '$.height'), json_extract(value, '$.rank'),
          json_extract(value, '$.sourceCount'), json_extract(value, '$.echoCount'),
          json_extract(value, '$.newParticipants')
        FROM json_each(${JSON.stringify(part)}) WHERE true
        ON CONFLICT (slot, topic_id) DO UPDATE SET state = excluded.state,
          height = excluded.height, rank = excluded.rank,
          source_count = excluded.source_count, echo_count = excluded.echo_count,
          new_participants = excluded.new_participants`),
    ),
    ...changed.map((n) =>
      db
        .update(topics)
        .set({ state: n.state, formedAt: n.formedAt, wentFlatAt: n.wentFlatAt })
        .where(eq(topics.id, n.id)),
    ),
  ];
  const [first, ...rest] = writes;
  if (first) await db.batch([first, ...rest]);

  // From radar's previous row (read before the slot), so a retry returns the same.
  return {
    events: output,
    topics: points.length,
    up: ranked.length,
    formed: results
      .filter((r) => r.row.waveAt !== null && (r.previous?.waveAt ?? null) === null)
      .map((r) => r.row.topicId),
    wentFlat: results
      .filter(
        (r) => r.previous?.state === "wave" && (r.row.state === "ebb" || r.row.state === "closed"),
      )
      .map((r) => r.row.topicId),
  };
}
