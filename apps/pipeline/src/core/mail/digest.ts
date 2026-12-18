/**
 * The morning mail's content with radar (ADR 0038, section 7): radar's
 * digest decides which events the day's morning edition carries, and each
 * one it carries is recorded in `event_deliveries`, so an event comes back
 * in a later edition only when its revision moved (`digest` in
 * `@breakerdelta/radar`, "推送去重"). With `waveAlgorithm` `v2` there is no
 * digest and the edition is v2's.
 *
 * Decided once per edition: the first call writes the rows with the
 * edition's key as their `reason`, and every later call (a retry, a later
 * run that day, a reader's own render) reads them back.
 */
import type { Settings } from "@bd/contracts";
import { type DeliverableEvent, type Delivered, digest, toParams } from "@bd/core";
import { type Db, drizzleOver } from "@bd/db";
import type { Database } from "@bd/ports";
import { sql } from "drizzle-orm";

/** The topics one morning edition carries, by id and by slug. */
export interface Carried {
  ids: ReadonlySet<string>;
  slugs: ReadonlySet<string>;
}

const reasonOf = (editionKey: string) => `morning:${editionKey}`;

async function carriedBy(db: Db, reason: string): Promise<Carried | null> {
  const rows = await db.values<[string, string]>(sql`
    SELECT d.event_id, t.slug FROM event_deliveries d JOIN topics t ON t.id = d.event_id
    WHERE d.kind = 'digest' AND d.reason = ${reason}
    ORDER BY d.event_id`);
  if (rows.length === 0) return null;
  return { ids: new Set(rows.map((r) => r[0])), slugs: new Set(rows.map((r) => r[1])) };
}

/**
 * The events the morning edition `editionKey` carries; null with v2. The
 * board is the latest finished run; an event is each topic's latest point
 * by then, merged topics left out.
 */
export async function morningDigest(
  contentDb: Database,
  settings: Settings,
  editionKey: string,
  now: number,
): Promise<Carried | null> {
  if (settings.waveAlgorithm !== "radar") return null;
  const db = drizzleOver(contentDb);
  const reason = reasonOf(editionKey);
  const decided = await carriedBy(db, reason);
  if (decided !== null) return decided;

  const events = await db.values<
    [string, DeliverableEvent["state"], number, number, number, number]
  >(sql`
    SELECT p.topic_id, p.state, p.early, p.heat, p.revision, p.rising
    FROM event_points p JOIN topics t ON t.id = p.topic_id
    WHERE t.merged_into IS NULL
      AND p.slot = (SELECT MAX(x.slot) FROM event_points x WHERE x.topic_id = p.topic_id
        AND x.slot <= (SELECT MAX(r.slot) FROM runs r WHERE r.status = 'done'))
      AND p.state IN ('wave', 'resonance')
    ORDER BY p.topic_id`);
  const history = await db.values<[string, number, number]>(sql`
    SELECT event_id, revision, at FROM event_deliveries WHERE kind = 'digest'`);
  const chosen = digest(
    events.map(([event, state, early, heat, revision, rising]) => ({
      event,
      state,
      early,
      heat,
      revision,
      rising: rising === 1,
    })),
    history.map(([event, revision, at]): Delivered => ({ event, revision, kind: "digest", at })),
    toParams(settings),
  );
  if (chosen.length === 0) return { ids: new Set(), slugs: new Set() };
  await db.run(sql`INSERT OR IGNORE INTO event_deliveries (event_id, revision, kind, reason, at)
    SELECT json_extract(value, '$.event'), json_extract(value, '$.revision'), 'digest',
      ${reason}, ${now}
    FROM json_each(${JSON.stringify(chosen.map((e) => ({ event: e.event, revision: e.revision })))})`);
  return (await carriedBy(db, reason)) ?? { ids: new Set(), slugs: new Set() };
}
