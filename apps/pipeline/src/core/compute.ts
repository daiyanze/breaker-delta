/**
 * The compute step (M1-13, #29): each live topic's state, wave height and
 * rank for this run, written as `wave_points` rows, and the topic's state
 * and dates updated to match. Every number comes from
 * `@bd/core` (invariant 1); this step only reads the inputs and writes the
 * results.
 *
 * 1. **Time.** The slot's start (`slotStart`), not the clock, so a retried
 *    or resumed attempt computes the same numbers.
 * 2. **Topics.** Not merged away, and up, or with an echo first seen in this
 *    slot or the `calmAfterDays` before it, or already given an up or flat
 *    point in this slot (an echo point there says nothing an echo topic's
 *    recent echoes do not: #449). A flat wave or an echo topic with no recent echo gets no new point;
 *    its last one stands, so an echo topic whose echoes are all older never
 *    forms, even if a merge brings it to the threshold. The last clause
 *    keeps a retry's topics the same as the first attempt's, after that
 *    attempt moved a wave to flat.
 * 3. **Echoes.** All of each topic's echoes from this slot or earlier, each
 *    with the heat of its latest `echo_metrics` row from this slot or
 *    earlier, 0 when it has none.
 * 4. **Rules.** `nextTopicStatus` gives the state (a topic not yet a wave
 *    forms only when its latest attention round, `latestAttention`, scores
 *    at least `attentionThreshold`, #675; echoes the assign model
 *    judged off scope, echoes from a `signal` group in `groupRoles` and
 *    echoes older than `staleHours` when first seen, #655, do not count
 *    toward forming; the last two do not keep a wave up either), `waveHeight` the height,
 *    `rankByHeight` the rank among up topics (null for the rest), and
 *    `newParticipants` an up wave's momentum (#676; null for the rest). With
 *    `heightPerParticipant` each participant counts its best echo, weighed
 *    by its group's role (`roleWeights`, a `relay` group's echoes marked
 *    `relay`). Under
 *    `heatNormalisation: "group"`, a group's reference heat is
 *    `groupHeatReferences` over every echo first seen in the same window as
 *    step 2, whatever its topic.
 * 5. **Write.** One batch: the points (written again with the same values on
 *    a retry), and the topics whose state or dates changed. A point that is
 *    up or flat is always written. A point that is still an echo is written
 *    only when it is the topic's first, its source or echo count differs
 *    from the topic's latest earlier point, or the topic already has a point
 *    in this slot (#449). Nothing reads an echo point's height or
 *    needs one per slot: pages and the changes step read up and flat points
 *    only, an echo point counts there as "not up", and the desk reads a
 *    topic's latest counts, which stay current (a desk recount computes the
 *    topics it changed, `topics` below). D1 bills every row written,
 *    and echo topics are most of the live ones. The last clause keeps a
 *    retry, or a desk correction's recount of the slot, from leaving a stale
 *    point behind.
 *
 * Setting `formed_at` here does not write the wave's `wave_formed` event:
 * the commit step writes it with the first summary (#34; owner's decision,
 * 2026-11-24). The board shows a wave
 * before its summary exists.
 *
 * Re-running the step for a slot, with the same settings, writes the same
 * rows and returns the same output. The output holds counts and topic ids only.
 */

import type { Settings } from "@bd/contracts";
import {
  countIndependentSources,
  type EchoLike,
  groupHeatReferences,
  isStale,
  newParticipants,
  nextTopicStatus,
  participantOf,
  rankByHeight,
  roundScore,
  slotStart,
  type TopicState,
  waveHeight,
} from "@bd/core";
import { type Db, echoes, topics } from "@bd/db";
import { asc, eq, sql } from "drizzle-orm";
import { LAUNCH_GROUPS } from "../sources/launch-groups.ts";
import { computeRadar } from "./compute-radar.ts";
import { computeEvents, type EventsOutput } from "./events.ts";
import type { Step } from "./runner.ts";
import { readSettings } from "./settings.ts";

/**
 * Each listed group's participant rule (#658), `domain` when it names none.
 * A group not in the source list counts as one participant, itself, as every
 * group did before #658.
 */
/** Groups whose items' date is not a publication date: never stale (#655). */
const UNDATED = new Set(
  LAUNCH_GROUPS.filter((g) => g.datedByPublication === false).map((g) => g.id),
);
const RULES = new Map(LAUNCH_GROUPS.map((g) => [g.id, g.participant ?? "domain"] as const));

/** What the step returns; the runner stores it in `run_steps.output`. */
export interface ComputeOutput {
  /**
   * Topics computed in this slot. Each is given a point, except an echo topic
   * whose counts did not change (#449).
   */
  topics: number;
  /** Of those, the ones up after this run. */
  up: number;
  /** Topics that became a wave in this slot. */
  formed: string[];
  /** Waves that went flat in this slot. */
  wentFlat: string[];
  /** radar's event model in shadow (ADR 0038): counts, or why it failed. */
  events: EventsOutput | { error: string };
}

const DAY_MS = 86_400_000;
/** Ids per `json_each` parameter, as in ingest. */
const CHUNK = 500;

function chunks<T>(rows: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += CHUNK) out.push(rows.slice(i, i + CHUNK));
  return out;
}

/** The heat of an echo's latest metrics row from `slot` or earlier; 0 when none. */
const heatAt = (slot: string) =>
  sql<number>`COALESCE((SELECT m.heat FROM echo_metrics m
    WHERE m.echo_id = ${echoes.id} AND m.slot <= ${slot}
    ORDER BY m.slot DESC LIMIT 1), 0)`;

interface TopicRow {
  id: string;
  state: TopicState;
  formedAt: number | null;
  wentFlatAt: number | null;
  /** Live only because the caller named it (`topics`): its counts are recomputed, not its state. */
  forced: number;
}

export async function liveTopics(
  db: Db,
  slot: string,
  since: number,
  include: readonly string[],
): Promise<TopicRow[]> {
  const live = sql`(${topics.state} = 'up'
    OR EXISTS (SELECT 1 FROM echoes e WHERE e.topic_id = ${topics.id}
      AND e.first_slot <= ${slot} AND e.first_seen_at >= ${since})
    OR EXISTS (SELECT 1 FROM wave_points w WHERE w.slot = ${slot}
      AND w.topic_id = ${topics.id} AND w.state <> 'echo'))`;
  return db
    .select({
      id: topics.id,
      state: topics.state,
      formedAt: topics.formedAt,
      wentFlatAt: topics.wentFlatAt,
      forced: sql<number>`NOT ${live}`,
    })
    .from(topics)
    .where(
      // An imported topic (ADR 0029) is frozen: no run computes it.
      sql`${topics.mergedInto} IS NULL AND ${topics.importedFrom} IS NULL AND (${live}
        OR (${topics.state} = 'echo'
          AND ${topics.id} IN (SELECT value FROM json_each(${JSON.stringify(include)}))))`,
    )
    .orderBy(asc(topics.id));
}

/**
 * Each topic's latest attention round at or before `slot` (#675): the
 * floor of the mean of its votes in the latest slot it was scored in
 * (`roundScore`), that slot, and the participants it was scored at. A topic
 * never scored is absent.
 */
export async function latestAttention(db: Db, slot: string, ids: readonly string[]) {
  const found = new Map<
    string,
    { slot: string; score: number; participants: number; votes: number }
  >();
  for (const part of chunks(ids)) {
    const rows = await db.values<[string, string, number, number]>(sql`
      SELECT a.topic_id, a.slot, a.score, a.participants FROM topic_attention a
      WHERE a.topic_id IN (SELECT value FROM json_each(${JSON.stringify(part)}))
        AND a.slot = (SELECT MAX(x.slot) FROM topic_attention x
          WHERE x.topic_id = a.topic_id AND x.slot <= ${slot})
      ORDER BY a.topic_id, a.vote`);
    const votes = new Map<string, { slot: string; scores: number[]; participants: number }>();
    for (const [id, at, score, participants] of rows) {
      const v = votes.get(id);
      if (v) v.scores.push(score);
      else votes.set(id, { slot: at, scores: [score], participants });
    }
    for (const [id, v] of votes) {
      found.set(id, {
        slot: v.slot,
        score: roundScore(v.scores) ?? 0,
        participants: v.participants,
        votes: v.scores.length,
      });
    }
  }
  return found;
}

/**
 * Each topic's latest point at or before `slot`: whether it is in `slot`
 * itself, and its state and counts.
 */
async function latestPoints(db: Db, slot: string, ids: readonly string[]) {
  const found = new Map<
    string,
    { here: boolean; state: string; sourceCount: number; echoCount: number }
  >();
  for (const part of chunks(ids)) {
    const rows = await db.values<[string, string, string, number, number]>(sql`
      SELECT p.topic_id, p.slot, p.state, p.source_count, p.echo_count FROM wave_points p
      WHERE p.topic_id IN (SELECT value FROM json_each(${JSON.stringify(part)}))
        AND p.slot = (SELECT MAX(x.slot) FROM wave_points x
          WHERE x.topic_id = p.topic_id AND x.slot <= ${slot})`);
    for (const [id, at, state, sourceCount, echoCount] of rows) {
      found.set(id, { here: at === slot, state, sourceCount, echoCount });
    }
  }
  return found;
}

export async function echoesOf(
  db: Db,
  slot: string,
  ids: readonly string[],
  counting: Pick<Settings, "groupRoles" | "staleHours">,
) {
  const byTopic = new Map<string, EchoLike[]>();
  for (const part of chunks(ids)) {
    const rows = await db
      .select({
        id: echoes.id,
        topicId: echoes.topicId,
        groupId: echoes.groupId,
        firstSeenAt: echoes.firstSeenAt,
        heat: heatAt(slot),
        url: echoes.url,
        title: echoes.title,
        scope: echoes.scope,
        publishedAt: echoes.publishedAt,
      })
      .from(echoes)
      .where(
        sql`${echoes.topicId} IN (SELECT value FROM json_each(${JSON.stringify(part)}))
          AND ${echoes.firstSlot} <= ${slot}`,
      )
      .orderBy(asc(echoes.id));
    for (const { topicId, url, title, scope, publishedAt, ...row } of rows) {
      if (topicId === null) continue;
      // Counted per participant (invariant 3, #658); the title and URL stay here.
      const echo: EchoLike = {
        ...row,
        participant: participantOf(
          { groupId: row.groupId, url, title },
          RULES.get(row.groupId) ?? "community",
        ),
        // #655: the assign model's plain "off scope" keeps it from forming a wave.
        ...(scope === "block" ? { outOfScope: true } : {}),
        // #655: a signal group's echo and old news found late add heat only.
        ...(counting.groupRoles[row.groupId] === "signal" ? { signalOnly: true } : {}),
        // #676: a relay group's echo weighs roleWeights.relay in the height.
        ...(counting.groupRoles[row.groupId] === "relay" ? { relay: true } : {}),
        ...(!UNDATED.has(row.groupId) && isStale(publishedAt, row.firstSeenAt, counting.staleHours)
          ? { stale: true }
          : {}),
      };
      const list = byTopic.get(topicId);
      if (list) list.push(echo);
      else byTopic.set(topicId, [echo]);
    }
  }
  return byTopic;
}

/** Every echo first seen in the window, any topic or none: the heat references' input. */
export async function windowEchoes(db: Db, slot: string, since: number) {
  return db
    .select({ groupId: echoes.groupId, heat: heatAt(slot) })
    .from(echoes)
    .where(sql`${echoes.firstSlot} <= ${slot} AND ${echoes.firstSeenAt} >= ${since}`);
}

/**
 * `settings`: the settings to compute with instead of the current ones. A
 * desk correction's recount passes those the slot was computed with (#77),
 * so a change saved since still takes effect from the next run only.
 * `topics`: echo topics to recount even when step 2 leaves them out. A
 * recount passes the topics its correction changed, so an echo topic left
 * with no recent echo still gets a point with its new counts: one that
 * skipped this slot (#449) has no point here to make it live. Such a topic
 * keeps its state (it stays an echo, whatever its counts), and a topic in
 * any other state is not added, so a recount never forms a wave or moves a
 * flat one from echoes step 2 would not look at.
 */
export function computeStep(
  opts: {
    settings?: Settings;
    topics?: readonly string[];
    /** Recorded fixtures' dates are the recording's: no echo is stale (#655). */
    ignoreSourceDates?: boolean;
  } = {},
): Step {
  return {
    name: "compute",
    async run(ctx): Promise<ComputeOutput> {
      const settings = opts.settings ?? (await readSettings(ctx.db, ctx.now())).settings;
      // ADR 0038: after the switch radar decides, and v2's rules do not run.
      if (settings.waveAlgorithm === "radar") {
        return computeRadar(ctx.db, ctx.slot, settings, {
          ignoreSourceDates: opts.ignoreSourceDates === true,
        });
      }
      const nowMs = slotStart(ctx.slot);
      const since = nowMs - settings.calmAfterDays * DAY_MS;
      const live = await liveTopics(ctx.db, ctx.slot, since, opts.topics ?? []);
      const byTopic = await echoesOf(
        ctx.db,
        ctx.slot,
        live.map((t) => t.id),
        opts.ignoreSourceDates ? { ...settings, staleHours: 0 } : settings,
      );
      const attention = await latestAttention(
        ctx.db,
        ctx.slot,
        live.filter((t) => t.formedAt === null).map((t) => t.id),
      );
      const params = {
        waveThreshold: settings.waveThreshold,
        calmAfterDays: settings.calmAfterDays,
        attentionThreshold: settings.attentionThreshold,
        halfLifeHours: settings.halfLifeHours,
        heightScale: settings.heightScale,
        sourceBonus: settings.sourceBonus,
        maxEchoesPerGroup: settings.maxEchoesPerGroup,
        heatNormalisation: settings.heatNormalisation,
        perParticipant: settings.heightPerParticipant,
        roleWeights: settings.roleWeights,
      };
      const reference =
        settings.heatNormalisation === "group"
          ? groupHeatReferences(
              await windowEchoes(ctx.db, ctx.slot, since),
              settings.heatReferencePercentile,
            )
          : undefined;

      const results = live.map((topic) => {
        const list = byTopic.get(topic.id) ?? [];
        // A forced topic keeps its state: its echoes are all older than the
        // window, so a recount must not form a wave from them (step 2).
        const next = topic.forced
          ? { state: topic.state, formedAt: topic.formedAt, wentFlatAt: topic.wentFlatAt }
          : nextTopicStatus(topic, list, nowMs, params, attention.get(topic.id)?.score ?? null);
        return {
          topic,
          next,
          height: waveHeight(list, nowMs, params, reference),
          // #676: momentum, for the changes step's rising rule; only up waves have one.
          newParticipants:
            next.state === "up"
              ? newParticipants(list, next.formedAt, nowMs, settings.momentumHours)
              : null,
          sourceCount: countIndependentSources(list),
          echoCount: list.length,
        };
      });
      const ranks = rankByHeight(
        results
          .filter((r) => r.next.state === "up")
          .map((r) => ({ id: r.topic.id, height: r.height })),
      );

      const computed = results.map((r) => ({
        topicId: r.topic.id,
        state: r.next.state,
        height: r.height,
        rank: ranks.get(r.topic.id) ?? null,
        sourceCount: r.sourceCount,
        echoCount: r.echoCount,
        newParticipants: r.newParticipants,
      }));
      const latest = await latestPoints(
        ctx.db,
        ctx.slot,
        computed.filter((p) => p.state === "echo").map((p) => p.topicId),
      );
      const points = computed.filter((p) => {
        if (p.state !== "echo") return true;
        const last = latest.get(p.topicId);
        return (
          last === undefined ||
          last.here ||
          last.state !== "echo" ||
          last.sourceCount !== p.sourceCount ||
          last.echoCount !== p.echoCount
        );
      });
      const changed = results.filter(
        (r) =>
          r.next.state !== r.topic.state ||
          r.next.formedAt !== r.topic.formedAt ||
          r.next.wentFlatAt !== r.topic.wentFlatAt,
      );
      const writes = [
        // One JSON parameter per chunk: D1 allows few bound parameters per statement.
        ...chunks(points).map((part) =>
          ctx.db.run(sql`INSERT INTO wave_points
              (slot, topic_id, state, height, rank, source_count, echo_count, new_participants)
            SELECT ${ctx.slot}, json_extract(value, '$.topicId'), json_extract(value, '$.state'),
              json_extract(value, '$.height'), json_extract(value, '$.rank'),
              json_extract(value, '$.sourceCount'), json_extract(value, '$.echoCount'),
              json_extract(value, '$.newParticipants')
            FROM json_each(${JSON.stringify(part)}) WHERE true
            ON CONFLICT (slot, topic_id) DO UPDATE SET state = excluded.state,
              height = excluded.height, rank = excluded.rank,
              source_count = excluded.source_count, echo_count = excluded.echo_count,
              new_participants = excluded.new_participants`),
        ),
        ...changed.map((r) =>
          ctx.db
            .update(topics)
            .set({ state: r.next.state, formedAt: r.next.formedAt, wentFlatAt: r.next.wentFlatAt })
            .where(eq(topics.id, r.topic.id)),
        ),
      ];
      const [first, ...rest] = writes;
      if (first) await ctx.db.batch([first, ...rest]);

      // ADR 0038, shadow mode: radar's event model beside v2, in its own
      // table. It must not stop v2's run: a failure is reported, not thrown.
      let events: EventsOutput | { error: string };
      try {
        events = await computeEvents(ctx.db, ctx.slot, settings, {
          ignoreSourceDates: opts.ignoreSourceDates === true,
        });
      } catch (e) {
        events = { error: e instanceof Error ? e.message.slice(0, 500) : "radar failed" };
      }

      return {
        events,
        topics: computed.length,
        up: ranks.size,
        formed: results.filter((r) => r.next.formedAt === nowMs).map((r) => r.topic.id),
        wentFlat: results
          .filter((r) => r.next.state === "flat" && r.next.wentFlatAt === nowMs)
          .map((r) => r.topic.id),
      };
    },
  };
}
