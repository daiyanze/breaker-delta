/**
 * The changes step (M1-14, #30): the `wave_rising` and `went_flat` events
 * of this run, read from the `wave_points` the compute step wrote. Whether a
 * wave rose comes from `@bd/core` (`newParticipants`, `crossedRising`);
 * this step only reads the points and writes the events.
 *
 * - **went_flat:** the topic's point in this slot is `flat` and its point
 *   before is `up`.
 * - **wave_rising** (#676, v2 algorithm #679): the point in this slot is
 *   `up`, and its momentum (`new_participants`: participants that joined
 *   within `momentumHours` after it formed) reaches
 *   `risingNewParticipants` while the topic's previous point's did not (a
 *   point with none, an echo or flat point, or one written before migration
 *   0023, counts as not reaching it). One heat spike is no longer a rise:
 *   new participants are. `detail` is `{ from, to, newParticipants, hours }`,
 *   `from` the height 24 hours before when the wave was up then (null
 *   otherwise) and `to` this point's height.
 *   `risingPercent24h` no longer writes events (#676); the mail still uses
 *   it to word a 24-hour change.
 *
 * With `waveAlgorithm: radar` (ADR 0038, section 7) a wave rises when
 * radar's `rising` turns true: its `event_points` row in this slot says
 * rising and its row before does not. `went_flat` reads the points the
 * compute step mapped from radar's states, as above.
 *
 * `wave_formed` is not written here: the commit step (#34) writes it with
 * the first summary (owner's decision, 2026-11-24, #237 and #30).
 *
 * Every event is dated at the slot's start. The events table's partial
 * unique indexes allow one of each type per topic and slot, so a retried or
 * resumed attempt inserts nothing new and returns the same output.
 */
import { crossedRising, slotId, slotStart } from "@bd/core";
import { type Db, wavePoints } from "@bd/db";
import { asc, eq, sql } from "drizzle-orm";
import type { Step } from "./runner.ts";
import { readSettings } from "./settings.ts";

/** What the step returns; the runner stores it in `run_steps.output`. */
export interface ChangesOutput {
  /** Waves that crossed the rising line in this slot. */
  rising: string[];
  /** Waves that went flat in this slot. */
  wentFlat: string[];
}

const DAY_MS = 86_400_000;
/** Rows per `json_each` parameter, as in compute. */
const CHUNK = 500;

function chunks<T>(rows: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += CHUNK) out.push(rows.slice(i, i + CHUNK));
  return out;
}

interface Point {
  slot: string;
  state: string;
  height: number;
  newParticipants: number | null;
}

/** The slot id of the minute 24 hours before `slot` starts; slot ids sort as text. */
const dayBefore = (slot: string) => slotId(slotStart(slot) - DAY_MS, 1);

/** The height 24 hours before, for the event's detail: the base point's, when it was up. */
const baseHeight = (p: Point | null) => (p !== null && p.state === "up" ? p.height : null);

const parse = (json: string | null): Point | null => (json === null ? null : JSON.parse(json));

/*
 * The subqueries below name the outer row as `wave_points.<column>`, not
 * `${wavePoints.<column>}`: in a select field drizzle renders a column
 * unqualified (`"slot"`), which inside the subquery would mean its own row.
 */

/** The topic's latest point before this one, as JSON. */
const previous = sql<
  string | null
>`(SELECT json_object('slot', p.slot, 'state', p.state, 'height', p.height,
    'newParticipants', p.new_participants)
  FROM wave_points p WHERE p.topic_id = wave_points.topic_id AND p.slot < wave_points.slot
  ORDER BY p.slot DESC LIMIT 1)`;

/** The topic's latest point at or before `cut`, as JSON. */
const latestBy = (cut: string) =>
  sql<string | null>`(SELECT json_object('slot', b.slot, 'state', b.state, 'height', b.height,
    'newParticipants', b.new_participants)
    FROM wave_points b WHERE b.topic_id = wave_points.topic_id AND b.slot <= ${cut}
    ORDER BY b.slot DESC LIMIT 1)`;

/**
 * The points of `slot`, each with the topic's point before it and its
 * 24-hour base; only the topics in `ids` when given.
 */
async function pointsAt(db: Db, slot: string, ids?: readonly string[]) {
  const parts = ids === undefined ? [undefined] : chunks(ids);
  const out = [];
  for (const part of parts) {
    const rows = await db
      .select({
        topicId: wavePoints.topicId,
        state: wavePoints.state,
        height: wavePoints.height,
        newParticipants: wavePoints.newParticipants,
        prev: previous,
        base: latestBy(dayBefore(slot)),
      })
      .from(wavePoints)
      .where(
        part === undefined
          ? eq(wavePoints.slot, slot)
          : sql`${wavePoints.slot} = ${slot}
              AND ${wavePoints.topicId} IN (SELECT value FROM json_each(${JSON.stringify(part)}))`,
      )
      .orderBy(asc(wavePoints.topicId));
    for (const r of rows) out.push({ ...r, prev: parse(r.prev), base: parse(r.base) });
  }
  return out;
}

/** Events whose radar `rising` turned true in this slot (ADR 0038). */
async function radarRising(db: Db, slot: string): Promise<Set<string>> {
  const rows = await db.values<[string]>(sql`
    SELECT p.topic_id FROM event_points p
    WHERE p.slot = ${slot} AND p.state = 'wave' AND p.rising = 1
      AND COALESCE((SELECT b.rising FROM event_points b WHERE b.topic_id = p.topic_id
        AND b.slot < ${slot} ORDER BY b.slot DESC LIMIT 1), 0) = 0
    ORDER BY p.topic_id`);
  return new Set(rows.map(([id]) => id));
}

export function changesStep(): Step {
  return {
    name: "changes",
    async run(ctx): Promise<ChangesOutput> {
      const { settings } = await readSettings(ctx.db, ctx.now());
      const line = settings.risingNewParticipants;
      const rows = await pointsAt(ctx.db, ctx.slot);

      const wentFlat = rows.filter((r) => r.state === "flat" && r.prev?.state === "up");

      // The previous point's momentum counts only when it was up.
      const momentum = (p: { state: string; newParticipants: number | null } | null) =>
        p !== null && p.state === "up" ? p.newParticipants : null;
      const turned =
        settings.waveAlgorithm === "radar" ? await radarRising(ctx.db, ctx.slot) : null;
      const rising = rows.filter((r) =>
        turned !== null
          ? r.state === "up" && turned.has(r.topicId)
          : r.state === "up" && crossedRising(momentum(r), momentum(r.prev), line),
      );

      const events = [
        ...rising.map((r) => ({
          type: "wave_rising",
          topicId: r.topicId,
          detail: JSON.stringify({
            from: baseHeight(r.base),
            to: r.height,
            newParticipants: r.newParticipants,
            hours: settings.momentumHours,
          }),
        })),
        ...wentFlat.map((r) => ({ type: "went_flat", topicId: r.topicId, detail: null })),
      ];
      const at = slotStart(ctx.slot);
      const writes = chunks(events).map((part) =>
        ctx.db.run(sql`INSERT INTO events (type, topic_id, slot, at, detail)
          SELECT json_extract(value, '$.type'), json_extract(value, '$.topicId'), ${ctx.slot}, ${at},
            json_extract(value, '$.detail')
          FROM json_each(${JSON.stringify(part)}) WHERE true
          ON CONFLICT DO NOTHING`),
      );
      const [first, ...rest] = writes;
      if (first) await ctx.db.batch([first, ...rest]);

      return { rising: rising.map((r) => r.topicId), wentFlat: wentFlat.map((r) => r.topicId) };
    },
  };
}
