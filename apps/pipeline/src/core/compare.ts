/**
 * The comparison report of ADR 0038, step 2: the same data under the old
 * wave rules (v2, `@breakerdelta/radar/topic`) and the new event model
 * (radar's `evaluate`). Nothing here has its own wave formula: it replays the
 * compute step slot by slot on scratch copies of the database, as `rebuild`
 * does, then measures what each algorithm decided.
 *
 * - **Replay.** In each scratch copy every point, topic state and event state
 *   goes back to the state before the first run. For each slot compute ran
 *   in, oldest first, the settings in force then are restored and the
 *   compute step runs: it writes v2's `wave_points` and radar's
 *   `event_points` (shadow mode). A second copy runs radar alone with the
 *   attention gate open, to show what the gate holds back (the attend step
 *   scores only v2's candidates during shadow mode).
 * - **Measures**, per algorithm: waves formed; hours from a topic's first
 *   echo to its wave; lead, the hours from the wave to the topic's first
 *   echo from a mainstream group (`radar.tier`, Google News), for waves
 *   that have one; and the final state of every topic.
 * - **Largest differences.** The 10 topics whose wave times differ most (a
 *   topic only one algorithm made a wave counts as forming at the end of the
 *   replay under the other), by id and state only.
 *
 * The result holds topic ids, states and numbers only, never fetched text
 * (invariant 6).
 */
import { HOUR, slotStart } from "@bd/core";
import { type Db, topics } from "@bd/db";
import { isNull, sql } from "drizzle-orm";
import { LAUNCH_GROUPS } from "../sources/launch-groups.ts";
import { computeStep } from "./compute.ts";
import { computeEvents } from "./events.ts";
import { computeSlots, settingsAt } from "./rebuild.ts";
import { readSettings } from "./settings.ts";

export const ALGORITHMS = ["v2", "radar", "radarGateOpen"] as const;
export type Algorithm = (typeof ALGORITHMS)[number];

/** One topic's outcome under one algorithm. */
export interface Outcome {
  state: string;
  /** When it became a wave (ms), or null. */
  waveAt: number | null;
}

export interface TopicOutcomes {
  id: string;
  firstSeenAt: number;
  /** First echo from a mainstream group (ms), or null. */
  mainstreamAt: number | null;
  by: Record<Algorithm, Outcome>;
}

export interface AlgorithmSummary {
  waves: number;
  /** Hours from first echo to wave, over the waves. */
  toWaveHours: { median: number | null; p90: number | null };
  /** Waves with a mainstream echo, and how many formed before it. */
  withMainstream: number;
  ahead: number;
  /** Hours from wave to the first mainstream echo (positive: earlier). */
  leadHours: { median: number | null; p90: number | null };
  states: Record<string, number>;
}

export interface Difference {
  id: string;
  v2: string;
  radar: string;
  v2ToWaveHours: number | null;
  radarToWaveHours: number | null;
}

export interface ComparisonReport {
  slots: number;
  first: string | null;
  last: string | null;
  topics: number;
  summaries: Record<Algorithm, AlgorithmSummary>;
  /** Topics both v2 and radar made waves, and radar's median hours earlier (positive) or later. */
  both: { waves: number; radarEarlierHours: number | null };
  onlyV2: number;
  onlyRadar: number;
  largest: Difference[];
}

const MAINSTREAM = LAUNCH_GROUPS.filter((g) => g.radar.tier === "mainstream").map((g) => g.id);

async function reset(db: Db): Promise<void> {
  await db.batch([
    db.run(sql`DELETE FROM wave_points`),
    db.run(sql`DELETE FROM event_points`),
    db.run(
      sql`UPDATE topics SET state = 'echo', formed_at = NULL, went_flat_at = NULL, event_state = NULL
        WHERE imported_from IS NULL`,
    ),
  ]);
}

/** What a replay changes: source dates ignored (fixtures), the attention gate off. */
export interface ReplayOptions {
  ignoreSourceDates?: boolean;
  /**
   * The data predates the attention gate (#675): it has no attention
   * rounds, so a gated replay forms nothing. Both replay with
   * `attentionThreshold` 0, as the data was computed (radar's gate is off
   * at 0, `toParams`); "radar" and "radar, gate open" then agree.
   */
  noGate?: boolean;
}

async function restoreSettings(
  stored: Db,
  scratch: Db,
  at: number,
  opts: ReplayOptions,
): Promise<void> {
  let json = await settingsAt(stored, at);
  if (json !== null && opts.noGate) {
    json = JSON.stringify({ ...(JSON.parse(json) as object), attentionThreshold: 0 });
  }
  if (json !== null) {
    await scratch.run(sql`UPDATE settings SET json = ${json}, updated_at = ${at} WHERE id = 1`);
  } else if (opts.noGate) {
    await scratch.run(
      sql`UPDATE settings SET json = json_set(json, '$.attentionThreshold', 0) WHERE id = 1`,
    );
  }
}

/**
 * Replay both algorithms. `scratch` and `open` are throwaway copies of
 * `stored` (never the content database itself): their points and states
 * are overwritten. `ignoreSourceDates` as for recorded fixtures.
 */
export async function replayBoth(
  stored: Db,
  scratch: Db,
  open: Db,
  opts: ReplayOptions = {},
): Promise<string[]> {
  const slots = await computeSlots(stored);
  await Promise.all([reset(scratch), reset(open)]);
  const step = computeStep(opts.ignoreSourceDates ? { ignoreSourceDates: true } : {});
  for (const { slot, at } of slots) {
    await restoreSettings(stored, scratch, at, opts);
    await step.run({ slot, db: scratch, now: () => at, outputs: new Map() });
    await restoreSettings(stored, open, at, opts);
    const { settings } = await readSettings(open, at);
    await computeEvents(open, slot, settings, {
      ignoreSourceDates: opts.ignoreSourceDates === true,
      gateOpen: true,
    });
  }
  return slots.map((s) => s.slot);
}

interface Facts {
  id: string;
  firstSeenAt: number;
  mainstreamAt: number | null;
}

async function topicFacts(db: Db): Promise<Facts[]> {
  const rows = await db.values<[string, number, number | null]>(sql`
    SELECT e.topic_id AS id, MIN(e.first_seen_at) AS first,
      MIN(CASE WHEN e.group_id IN (SELECT value FROM json_each(${JSON.stringify(MAINSTREAM)}))
        THEN e.first_seen_at END) AS mainstream
    FROM echoes e JOIN topics t ON t.id = e.topic_id
    WHERE t.imported_from IS NULL
    GROUP BY e.topic_id
    ORDER BY e.topic_id`);
  return rows.map(([id, first, mainstream]) => ({
    id,
    firstSeenAt: first,
    mainstreamAt: mainstream,
  }));
}

async function v2Outcomes(db: Db): Promise<Map<string, Outcome>> {
  const rows = await db
    .select({ id: topics.id, state: topics.state, formedAt: topics.formedAt })
    .from(topics)
    .where(isNull(topics.importedFrom));
  return new Map(rows.map((r) => [r.id, { state: r.state, waveAt: r.formedAt }]));
}

async function radarOutcomes(db: Db): Promise<Map<string, Outcome>> {
  const rows = await db.values<[string, string | null, number | null]>(sql`
    SELECT t.id, t.event_state AS state,
      (SELECT MIN(p.wave_at) FROM event_points p WHERE p.topic_id = t.id) AS wave_at
    FROM topics t WHERE t.imported_from IS NULL`);
  return new Map(rows.map(([id, state, waveAt]) => [id, { state: state ?? "unseen", waveAt }]));
}

/** The q-quantile of sorted values (nearest rank), rounded to 0.1. */
export function quantile(sorted: readonly number[], q: number): number | null {
  if (sorted.length === 0) return null;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return Math.round((sorted[i] as number) * 10) / 10;
}

const sortNum = (xs: number[]) => xs.sort((a, b) => a - b);
const hours = (ms: number) => ms / HOUR;

export function summarise(list: readonly TopicOutcomes[], algorithm: Algorithm): AlgorithmSummary {
  const toWave: number[] = [];
  const lead: number[] = [];
  const states: Record<string, number> = {};
  let ahead = 0;
  for (const t of list) {
    const o = t.by[algorithm];
    states[o.state] = (states[o.state] ?? 0) + 1;
    if (o.waveAt === null) continue;
    // v2 dates a wave at its slot's start, which can precede the first echo seen in that slot.
    toWave.push(Math.max(0, hours(o.waveAt - t.firstSeenAt)));
    if (t.mainstreamAt !== null) {
      const l = hours(t.mainstreamAt - o.waveAt);
      lead.push(l);
      if (l > 0) ahead++;
    }
  }
  sortNum(toWave);
  sortNum(lead);
  return {
    waves: toWave.length,
    toWaveHours: { median: quantile(toWave, 0.5), p90: quantile(toWave, 0.9) },
    withMainstream: lead.length,
    ahead,
    leadHours: { median: quantile(lead, 0.5), p90: quantile(lead, 0.9) },
    states,
  };
}

/**
 * Builds the report from each topic's outcomes; `end` is the replay's last
 * slot start, the wave time a topic gets when only the other algorithm
 * made it a wave.
 */
export function report(
  list: readonly TopicOutcomes[],
  slots: readonly string[],
  end: number,
): ComparisonReport {
  const summaries = Object.fromEntries(ALGORITHMS.map((a) => [a, summarise(list, a)])) as Record<
    Algorithm,
    AlgorithmSummary
  >;
  const earlier: number[] = [];
  let onlyV2 = 0;
  let onlyRadar = 0;
  const scored: { d: Difference; oneSided: boolean; gap: number }[] = [];
  for (const t of list) {
    const v = t.by.v2.waveAt;
    const r = t.by.radar.waveAt;
    if (v !== null && r !== null) earlier.push(hours(v - r));
    else if (v !== null) onlyV2++;
    else if (r !== null) onlyRadar++;
    if (v === null && r === null) continue;
    // A wave under one only ranks above any timing gap, then by how long it has been one.
    const oneSided = v === null || r === null;
    const gap = Math.abs((v ?? end) - (r ?? end));
    const toWave = (at: number | null) =>
      at === null ? null : Math.round(Math.max(0, hours(at - t.firstSeenAt)) * 10) / 10;
    scored.push({
      oneSided,
      gap,
      d: {
        id: t.id,
        v2: t.by.v2.state,
        radar: t.by.radar.state,
        v2ToWaveHours: toWave(v),
        radarToWaveHours: toWave(r),
      },
    });
  }
  scored.sort(
    (a, b) =>
      Number(b.oneSided) - Number(a.oneSided) ||
      b.gap - a.gap ||
      (a.d.id < b.d.id ? -1 : a.d.id > b.d.id ? 1 : 0),
  );
  sortNum(earlier);
  return {
    slots: slots.length,
    first: slots[0] ?? null,
    last: slots.at(-1) ?? null,
    topics: list.length,
    summaries,
    both: { waves: earlier.length, radarEarlierHours: quantile(earlier, 0.5) },
    onlyV2,
    onlyRadar,
    largest: scored
      .filter((s) => s.oneSided || s.gap > 0)
      .slice(0, 10)
      .map((s) => s.d),
  };
}

/** Replays both algorithms on the scratch copies and reports (see the file's comment). */
export async function compareAlgorithms(
  stored: Db,
  scratch: Db,
  open: Db,
  opts: ReplayOptions = {},
): Promise<ComparisonReport> {
  const slots = await replayBoth(stored, scratch, open, opts);
  const [facts, v2, radar, gateOpen] = await Promise.all([
    topicFacts(scratch),
    v2Outcomes(scratch),
    radarOutcomes(scratch),
    radarOutcomes(open),
  ]);
  const none: Outcome = { state: "unseen", waveAt: null };
  const list = facts.map((f) => ({
    ...f,
    by: {
      v2: v2.get(f.id) ?? none,
      radar: radar.get(f.id) ?? none,
      radarGateOpen: gateOpen.get(f.id) ?? none,
    },
  }));
  const last = slots.at(-1);
  const end = last ? slotStart(last) : 0;
  return report(list, slots, end);
}

/** The report as Markdown: ids, states and numbers only. */
export function formatReport(r: ComparisonReport): string {
  const n = (x: number | string | null) => (x === null ? "-" : String(x));
  const names: Record<Algorithm, string> = {
    v2: "v2 (current)",
    radar: "radar",
    radarGateOpen: "radar, gate open",
  };
  const stateNames = (s: Record<string, number>) =>
    Object.entries(s)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, v]) => `${k} ${v}`)
      .join(", ");
  const lines = [
    "# Wave algorithms compared (ADR 0038)",
    "",
    `${r.slots} slots replayed (${n(r.first)} to ${n(r.last)}), ${r.topics} topics.`,
    "",
    "| | Waves | Hours to wave, median | p90 | Waves with a mainstream echo | Formed before it | Lead hours, median | p90 |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...ALGORITHMS.map((a) => {
      const s = r.summaries[a];
      return `| ${names[a]} | ${s.waves} | ${n(s.toWaveHours.median)} | ${n(s.toWaveHours.p90)} | ${s.withMainstream} | ${s.ahead} | ${n(s.leadHours.median)} | ${n(s.leadHours.p90)} |`;
    }),
    "",
    `Waves under both: ${r.both.waves}; radar formed them ${n(r.both.radarEarlierHours)} hours earlier (median; negative is later). Only v2: ${r.onlyV2}. Only radar: ${r.onlyRadar}.`,
    "",
    "Final states:",
    "",
    ...ALGORITHMS.map((a) => `- ${names[a]}: ${stateNames(r.summaries[a].states)}`),
    "",
    "## The 10 largest differences",
    "",
    "| Topic | v2 state | radar state | v2 hours to wave | radar hours to wave |",
    "| --- | --- | --- | --- | --- |",
    ...r.largest.map(
      (d) =>
        `| ${d.id} | ${d.v2} | ${d.radar} | ${n(d.v2ToWaveHours)} | ${n(d.radarToWaveHours)} |`,
    ),
  ];
  return `${lines.join("\n")}\n`;
}
