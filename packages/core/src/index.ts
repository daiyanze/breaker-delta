/**
 * Pure rules. No IO and no clock: time is always a parameter.
 * See CLAUDE.md "Invariants" before changing anything here.
 */

import { passesAttention } from "./attention.ts";

/** The fields of an echo that the rules need. */
export interface EchoLike {
  id: string;
  /** Fetch group the echo came from. */
  groupId: string;
  /**
   * The participant it counts for (`participantOf`, #658): one publisher,
   * company or community. Left out, the echo counts for its group.
   */
  participant?: string;
  /** Epoch milliseconds when the echo was first seen. */
  firstSeenAt: number;
  /** Source-native heat (points, stars, upvotes...). Missing heat is 0. */
  heat: number;
  /**
   * Set when the assign model judged the echo plainly off the site's scope
   * (#655): it stays with its topic and adds heat, but never counts toward
   * forming a wave (`nextTopicStatus`).
   */
  outOfScope?: boolean;
  /**
   * Set when its fetch group's role is `signal` (#655): a heat signal such as
   * a most-read or trending list. It adds heat, but never counts toward
   * forming a wave and never keeps one up (`nextTopicStatus`).
   */
  signalOnly?: boolean;
  /**
   * Set when its fetch group's role is `relay` (#655): it republishes
   * others. It counts like an editorial echo, but weighs `roleWeights.relay`
   * in the height (#676).
   */
  relay?: boolean;
  /**
   * Set when its source dated it more than `staleHours` before it was first
   * seen (`isStale`, #655): old news found late. It adds heat, but never
   * counts toward forming a wave and never keeps one up.
   */
  stale?: boolean;
}

export interface WaveParams {
  /** Independent sources needed for a topic to count as a wave. */
  waveThreshold: number;
  /** Hours for an echo's contribution to halve. */
  halfLifeHours: number;
  /** Multiplies the whole height. Positive. */
  heightScale: number;
  /** Extra weight per independent source after the first. 0 or more. */
  sourceBonus: number;
  /** Echo scores counted per fetch group, highest first. 0: every echo counts. */
  maxEchoesPerGroup: number;
  /**
   * "none": heat in the source's own units (points, stars...).
   * "group": heat divided by the group's reference heat (`HeatReference`).
   */
  heatNormalisation: "none" | "group";
  /**
   * #676: each participant (`participantOf`) counts only its best echo, and
   * the source bonus counts participants, signal groups left out. Left out
   * or false: every echo counts, by fetch group (the v1 formula).
   */
  perParticipant?: boolean;
  /**
   * #676: what an echo of each group role weighs in the height. Left out:
   * every role weighs 1.
   */
  roleWeights?: RoleWeights;
}

/** An echo's weight in the height by its group's role (#676). */
export interface RoleWeights {
  editorial: number;
  relay: number;
  signal: number;
}

/** The role weight of one echo: signal, relay, else editorial. */
function roleWeight(e: EchoLike, w: RoleWeights | undefined): number {
  if (w === undefined) return 1;
  return e.signalOnly === true ? w.signal : e.relay === true ? w.relay : w.editorial;
}

/**
 * Reference heat per fetch group, by group id: what "a lot of heat" means in
 * that group's units. Derived data, not a setting: the caller computes it
 * (for example with `groupHeatReferences` over the group's recent echoes)
 * and passes it in. Core only divides by it.
 */
export type HeatReference = ReadonlyMap<string, number>;

const HOUR_MS = 3_600_000;

/**
 * Independent sources are counted per participant (invariant 3, #658): one
 * publisher, company or community counts once across all fetch groups. An
 * echo with no participant counts for its fetch group, as before.
 */
export function countIndependentSources(echoes: readonly EchoLike[]): number {
  return new Set(echoes.map((e) => e.participant ?? `group:${e.groupId}`)).size;
}

/**
 * The echoes that may form a wave: all but those marked `outOfScope` (#655).
 * An echo the model was not asked about, or judged `unknown`, is in scope:
 * only a plain "off scope" keeps it out.
 */
export function inScope<E extends EchoLike>(echoes: readonly E[]): E[] {
  return echoes.filter((e) => e.outOfScope !== true);
}

/**
 * The echoes that count toward forming a wave: in scope (`inScope`), and
 * neither from a signal group nor stale (#655).
 */
export function formingEchoes<E extends EchoLike>(echoes: readonly E[]): E[] {
  return inScope(echoes).filter((e) => e.signalOnly !== true && e.stale !== true);
}

/**
 * Whether an echo was old news when first seen (#655, AIHOT's
 * stale-on-discovery rule): its source dated it more than `staleHours`
 * before `firstSeenAt`. No date, or `staleHours` 0, is never stale.
 */
export function isStale(
  publishedAt: number | null | undefined,
  firstSeenAt: number,
  staleHours: number,
): boolean {
  if (publishedAt === null || publishedAt === undefined || staleHours <= 0) return false;
  return firstSeenAt - publishedAt > staleHours * HOUR_MS;
}

export function isWave(echoes: readonly EchoLike[], params: WaveParams): boolean {
  return countIndependentSources(formingEchoes(echoes)) >= params.waveThreshold;
}

/**
 * Wave height. The coefficients come from settings (#28); their values are
 * fixed by a follow-up ADR. Two properties must hold for every parameter set
 * and are tested:
 *   1. adding an echo from a new independent source never lowers the height;
 *   2. with the same echoes, the height never rises as time passes.
 *
 * Per echo: score = (1 + log10(1 + heat')) * 0.5^(ageHours / halfLifeHours),
 * where heat' is the echo's heat, or heat / reference for its group when
 * `heatNormalisation` is "group" (0 when the group has no positive
 * reference). Per group, only the `maxEchoesPerGroup` highest scores count
 * (all when 0). Height = heightScale * sum * (1 + sourceBonus * (sources - 1)).
 *
 * With `perParticipant` (#676, v2 algorithm #679) each echo's score is
 * also multiplied by its role weight (`roleWeights`), each participant
 * counts only its best score, and the bonus counts the participants that
 * are not signal groups (at least 1):
 *   H = heightScale * sum over participants of max over its echoes of
 *       r * (1 + log10(1 + heat')) * 0.5^(age / halfLife) * (1 + sourceBonus * (P - 1)).
 * One outlet posting five times then weighs as one echo, and a signal
 * group's heat weighs less than an outlet's report.
 *
 * `heatReference` is required when `heatNormalisation` is "group" and
 * ignored otherwise. It is an input: the height of a fixed set of echoes
 * changes when the caller passes a different reference.
 */
export function waveHeight(
  echoes: readonly EchoLike[],
  nowMs: number,
  params: WaveParams,
  heatReference?: HeatReference,
): number {
  if (echoes.length === 0) return 0;
  if (params.heatNormalisation === "group" && heatReference === undefined) {
    throw new Error('waveHeight: heatNormalisation "group" needs a heatReference');
  }
  if (params.perParticipant === true)
    return participantHeight(echoes, nowMs, params, heatReference);
  const scoresByGroup = new Map<string, number[]>();
  let sum = 0;
  for (const e of echoes) {
    const ageHours = Math.max(0, (nowMs - e.firstSeenAt) / HOUR_MS);
    const freshness = 0.5 ** (ageHours / params.halfLifeHours);
    const rawHeat = Math.max(0, e.heat);
    let heat = rawHeat;
    if (params.heatNormalisation === "group") {
      const ref = heatReference?.get(e.groupId) ?? 0;
      heat = ref > 0 ? rawHeat / ref : 0;
    }
    const score = (1 + Math.log10(1 + heat)) * freshness;
    // Uncapped, add in input order, so the defaults give the old formula's
    // numbers bit for bit (#28).
    if (params.maxEchoesPerGroup === 0) sum += score;
    const scores = scoresByGroup.get(e.groupId);
    if (scores) scores.push(score);
    else scoresByGroup.set(e.groupId, [score]);
  }
  if (params.maxEchoesPerGroup > 0) {
    for (const scores of scoresByGroup.values()) {
      scores.sort((a, b) => b - a);
      for (const s of scores.slice(0, params.maxEchoesPerGroup)) sum += s;
    }
  }
  const sources = scoresByGroup.size;
  return params.heightScale * sum * (1 + params.sourceBonus * (sources - 1));
}

/** One echo's score before role weight: heat and freshness. */
function echoScore(
  e: EchoLike,
  nowMs: number,
  params: WaveParams,
  heatReference?: HeatReference,
): number {
  const ageHours = Math.max(0, (nowMs - e.firstSeenAt) / HOUR_MS);
  const freshness = 0.5 ** (ageHours / params.halfLifeHours);
  const rawHeat = Math.max(0, e.heat);
  let heat = rawHeat;
  if (params.heatNormalisation === "group") {
    const ref = heatReference?.get(e.groupId) ?? 0;
    heat = ref > 0 ? rawHeat / ref : 0;
  }
  return (1 + Math.log10(1 + heat)) * freshness;
}

/** `waveHeight` with `perParticipant` (#676). */
function participantHeight(
  echoes: readonly EchoLike[],
  nowMs: number,
  params: WaveParams,
  heatReference?: HeatReference,
): number {
  const best = new Map<string, number>();
  for (const e of echoes) {
    const key = e.participant ?? `group:${e.groupId}`;
    const score = roleWeight(e, params.roleWeights) * echoScore(e, nowMs, params, heatReference);
    best.set(key, Math.max(best.get(key) ?? 0, score));
  }
  let sum = 0;
  // In key order, so the sum does not depend on input order.
  for (const key of [...best.keys()].sort()) sum += best.get(key) ?? 0;
  const counted = countIndependentSources(echoes.filter((e) => e.signalOnly !== true));
  return params.heightScale * sum * (1 + params.sourceBonus * (Math.max(1, counted) - 1));
}

/**
 * Reference heat per group: the `percentile` (0 to 100, nearest rank) of the
 * heats of the given echoes in each group. Negative heat counts as 0. The
 * caller chooses which echoes (for example a group's echoes of the last few
 * days); a group whose reference is 0 gets no heat under "group".
 */
export function groupHeatReferences(
  echoes: readonly Pick<EchoLike, "groupId" | "heat">[],
  percentile: number,
): Map<string, number> {
  const heats = new Map<string, number[]>();
  for (const e of echoes) {
    const list = heats.get(e.groupId);
    const h = Math.max(0, e.heat);
    if (list) list.push(h);
    else heats.set(e.groupId, [h]);
  }
  const p = Math.min(100, Math.max(0, percentile));
  const out = new Map<string, number>();
  for (const [group, list] of heats) {
    list.sort((a, b) => a - b);
    const rank = Math.max(1, Math.ceil((p * list.length) / 100));
    out.set(group, list[rank - 1] as number);
  }
  return out;
}

/** echo: not a wave yet; up: a wave; flat: a wave that has gone flat. */
export type TopicState = "echo" | "up" | "flat";

/** What a topic carries from one run to the next. Times are epoch ms. */
export interface TopicStatus {
  state: TopicState;
  /** When it first became a wave; null while it never was one. */
  formedAt: number | null;
  /** When it last went flat; null unless it is flat now. */
  wentFlatAt: number | null;
}

export interface StateParams {
  waveThreshold: number;
  /** Days without a new echo after which a wave goes flat. */
  calmAfterDays: number;
  /**
   * The attention gate (#675): the score a topic needs to form, 0 to 100.
   * Left out or 0: no gate.
   */
  attentionThreshold?: number;
}

const DAY_MS = 86_400_000;

/**
 * A topic's status at `nowMs`, from its status at the previous run and all
 * of its echoes now.
 *
 * - echo -> up when its attention score `attention` passes the gate
 *   (`passesAttention`, #675: always when `attentionThreshold` is 0 or left
 *   out; never with no score) and its forming echoes (`formingEchoes`: in scope, not
 *   from a signal group, not stale) come from
 *   `waveThreshold` independent sources, so a topic the assign model found
 *   off scope stays an echo topic, off every public page (#655).
 *   `formedAt` is set once and never changes after.
 * - A topic that was ever a wave is never an echo again, even when a split
 *   or a reassignment leaves it fewer sources: its summary stays.
 * - up -> flat when its latest activity (the later of its latest echo,
 *   signal-group and stale echoes left out, and `formedAt`) is `calmAfterDays` or more before `nowMs`.
 * - flat -> up when a newer echo brings its latest activity back inside
 *   `calmAfterDays`; `wentFlatAt` is cleared, and set again if it goes flat
 *   again.
 *
 * Applying it again at the same `nowMs` to its own result returns that
 * result unchanged, so a step that is retried writes the same values.
 */
export function nextTopicStatus(
  prev: TopicStatus,
  echoes: readonly EchoLike[],
  nowMs: number,
  params: StateParams,
  attention: number | null = null,
): TopicStatus {
  const wasWave = prev.formedAt !== null;
  if (
    !wasWave &&
    (countIndependentSources(formingEchoes(echoes)) < params.waveThreshold ||
      !passesAttention(attention, params.attentionThreshold ?? 0))
  ) {
    return { state: "echo", formedAt: null, wentFlatAt: null };
  }
  const formedAt = prev.formedAt ?? nowMs;
  let lastActive = formedAt;
  // A signal group's or a stale echo never keeps a wave up (#655).
  for (const e of echoes) {
    if (e.signalOnly === true || e.stale === true) continue;
    lastActive = Math.max(lastActive, e.firstSeenAt);
  }
  if (nowMs - lastActive >= params.calmAfterDays * DAY_MS) {
    const wentFlatAt = prev.state === "flat" && prev.wentFlatAt !== null ? prev.wentFlatAt : nowMs;
    return { state: "flat", formedAt, wentFlatAt };
  }
  return { state: "up", formedAt, wentFlatAt: null };
}

/**
 * The survivor's status when topic `from` is merged into `into` (#77), before
 * a run looks at its echoes: the earlier formation date of the two (owner's
 * rule, 2026-11-20). It is a wave when either was, since a wave never becomes
 * an echo topic again (`nextTopicStatus`); up when either is up, else flat
 * since the later of their flat dates. Two echo topics give an echo topic.
 * The compute step then applies `nextTopicStatus` from this status, as for
 * any topic: it decides whether the merged echoes keep it up, make it flat,
 * or make an echo topic a wave.
 */
export function mergedTopicStatus(into: TopicStatus, from: TopicStatus): TopicStatus {
  const formed = [into.formedAt, from.formedAt].filter((t): t is number => t !== null);
  if (formed.length === 0) return { state: "echo", formedAt: null, wentFlatAt: null };
  const formedAt = Math.min(...formed);
  if (into.state === "up" || from.state === "up") {
    return { state: "up", formedAt, wentFlatAt: null };
  }
  const flat = [into, from].flatMap((t) =>
    t.state === "flat" && t.wentFlatAt !== null ? [t.wentFlatAt] : [],
  );
  return { state: "flat", formedAt, wentFlatAt: flat.length > 0 ? Math.max(...flat) : formedAt };
}

/**
 * Ranks 1, 2, ... by height, highest first; equal heights are ordered by id
 * so the ranking never depends on input order.
 */
export function rankByHeight(
  topics: readonly { id: string; height: number }[],
): Map<string, number> {
  const sorted = [...topics].sort(
    (a, b) => b.height - a.height || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  return new Map(sorted.map((t, i) => [t.id, i + 1]));
}

/**
 * A wave's height change, in percent, from `base` (its height 24 hours
 * earlier) to `height`. Null when there is no base: the wave was not up
 * then, or its height was not above 0.
 */
export function change24h(height: number, base: number | null): number | null {
  if (base === null || !(base > 0)) return null;
  return ((height - base) / base) * 100;
}

/**
 * Whether a wave crossed the rising line in this run: its measure reaches
 * `risingPercent` now and did not at the previous run (null counts as not
 * reaching it). Since #676 the measure is its momentum (`newParticipants`)
 * and the line `risingNewParticipants`; it was the 24-hour change
 * (`change24h`) against `risingPercent24h`. A wave that stays above the line is not
 * counted again until it falls below and crosses again, so two runs in a row
 * never both cross.
 */
export function crossedRising(
  now: number | null,
  previous: number | null,
  risingPercent: number,
): boolean {
  const reaches = (c: number | null) => c !== null && c >= risingPercent;
  return reaches(now) && !reaches(previous);
}

/**
 * A wave's momentum (#676, v2 algorithm #679): the participants whose first
 * forming echo (`formingEchoes`) in the topic was first seen within the last
 * `hours` before `nowMs`, and after the wave formed. A participant already
 * in the topic before then is not new. 0 for a topic that never formed, so
 * forming is never counted as rising. `crossedRising` with
 * `risingNewParticipants` as the line decides a `wave_rising` event.
 */
export function newParticipants(
  echoes: readonly EchoLike[],
  formedAt: number | null,
  nowMs: number,
  hours: number,
): number {
  if (formedAt === null || hours <= 0) return 0;
  const first = new Map<string, number>();
  for (const e of formingEchoes(echoes)) {
    const key = e.participant ?? `group:${e.groupId}`;
    first.set(key, Math.min(first.get(key) ?? Number.POSITIVE_INFINITY, e.firstSeenAt));
  }
  const since = Math.max(formedAt, nowMs - hours * HOUR_MS);
  let n = 0;
  for (const at of first.values()) if (at > since && at <= nowMs) n++;
  return n;
}

/** Why a summary is written. `rewrite` is not decided here: no rule writes it yet. */
export type SummaryReason = "formed" | "new_echoes";

/** What `summaryDue` needs to know about one wave. */
export interface SummaryState {
  /** Whether it has a published summary. */
  published: boolean;
  /** How many of its echoes were first seen after its latest published summary. */
  newEchoes: number;
}

/**
 * Whether a wave needs a summary, and why; null when it does not.
 *
 * - **formed:** it has no published summary.
 * - **new_echoes:** at least `rewriteAfterNewEchoes` of its echoes are newer
 *   than its latest published summary.
 *
 * It does not say since when: that would need the slot each echo joined the
 * topic, which is not recorded. The order comes from `selectForSummary`.
 */
export function summaryDue(s: SummaryState, rewriteAfterNewEchoes: number): SummaryReason | null {
  if (!s.published) return "formed";
  return s.newEchoes >= Math.max(1, Math.floor(rewriteAfterNewEchoes)) ? "new_echoes" : null;
}

export interface SummaryCandidate {
  id: string;
  height: number;
  reason: SummaryReason;
}

/**
 * The topics summarised in this run, at most `budget`, and the rest, which
 * wait for the next run.
 *
 * First summaries (`formed`) go before rewrites (`new_echoes`), whatever
 * else: a new wave with no summary must not wait behind waves that already
 * have one (#664). Within each of the two, the order below holds.
 *
 * `waitedBefore` is the previous run's `waiting` list, in its order. The
 * candidates in it go first, in that order; then the others, highest first,
 * then by id, so the order never depends on input order. A topic left over
 * budget is therefore taken in the next run ahead of every topic that was
 * not waiting, however high, and a backlog bigger than the budget drains in
 * the order it built up. A topic that was selected and did not get a
 * summary (its attempt was discarded) was not waiting, so it goes with the
 * others by height, behind the topics it left waiting.
 */
export function selectForSummary<T extends SummaryCandidate>(
  candidates: readonly T[],
  budget: number,
  waitedBefore: readonly string[] = [],
): { selected: T[]; waiting: T[] } {
  const place = new Map<string, number>();
  for (const [i, id] of waitedBefore.entries()) if (!place.has(id)) place.set(id, i);
  const sorted = [...candidates].sort((a, b) => {
    const fa = a.reason === "formed" ? 0 : 1;
    const fb = b.reason === "formed" ? 0 : 1;
    if (fa !== fb) return fa - fb;
    const pa = place.get(a.id) ?? Number.POSITIVE_INFINITY;
    const pb = place.get(b.id) ?? Number.POSITIVE_INFINITY;
    if (pa !== pb) return pa < pb ? -1 : 1;
    return b.height - a.height || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
  const n = Math.max(0, Math.floor(budget));
  return { selected: sorted.slice(0, n), waiting: sorted.slice(n) };
}

/** Epoch ms of the start of a slot from `slotId`; throws on anything else. */
export function slotStart(slot: string): number {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})$/.exec(slot);
  if (!m) throw new Error(`slotStart: not a slot id: ${slot}`);
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  const ms = Date.UTC(y, mo - 1, d, h, mi);
  const back = new Date(ms);
  if (back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d || h > 23 || mi > 59) {
    throw new Error(`slotStart: not a slot id: ${slot}`);
  }
  return ms;
}

/**
 * Deterministic id of the run slot that contains `nowMs`, e.g. "20261201T0900".
 * Only letters, digits and "T" so it is valid as a workflow instance id.
 */
export function slotId(nowMs: number, intervalMinutes: number): string {
  const intervalMs = Math.max(1, Math.floor(intervalMinutes)) * 60_000;
  const start = new Date(Math.floor(nowMs / intervalMs) * intervalMs);
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return (
    `${p(start.getUTCFullYear(), 4)}${p(start.getUTCMonth() + 1)}${p(start.getUTCDate())}` +
    `T${p(start.getUTCHours())}${p(start.getUTCMinutes())}`
  );
}

/** A run is due when the current slot differs from the last one that ran. */
export function isRunDue(lastSlot: string | null, nowMs: number, intervalMinutes: number): boolean {
  return lastSlot !== slotId(nowMs, intervalMinutes);
}

export {
  type AttentionWeights,
  attentionScore,
  needsAttention,
  needsSecondVote,
  passesAttention,
  roundScore,
} from "./attention.ts";
export {
  countFirstHandSources,
  EVENT_RISK_FLAGS,
  type EvidenceSource,
  isHighRisk,
  isUnverified,
  NAMED_RISK_FLAGS,
  unsupportedFacts,
  unverifiedWording,
} from "./fact-gate.ts";
export {
  mainLabel,
  type ParticipantRule,
  type ParticipantSource,
  participantOf,
} from "./participant.ts";
export { normaliseUrl } from "./url.ts";

// Early signals and lead time (#677, v2 wave algorithm #679): which topics
// below the wave threshold may be early signals, and how far ahead of the
// media a wave was seen.

/**
 * A first-hand echo: one that may form a wave (`formingEchoes`: in scope,
 * not a signal group, not stale) and is not a relay's republication.
 */
export function firstHand<E extends EchoLike>(echoes: readonly E[]): E[] {
  return formingEchoes(echoes).filter((e) => e.relay !== true);
}

/**
 * Whether a topic that is not a wave may be an early signal: it has a
 * first-hand echo, and either an echo from one of `earlyGroups` or an echo
 * whose heat reaches its group's reference in `hotHeat` (the
 * `earlyHeatPercentile` of the group's recent heat). A group with no
 * positive reference makes no echo hot.
 */
export function isEarlyCandidate(
  echoes: readonly EchoLike[],
  earlyGroups: readonly string[],
  hotHeat: HeatReference,
): boolean {
  const own = firstHand(echoes);
  if (own.length === 0) return false;
  const groups = new Set(earlyGroups);
  return echoes.some((e) => {
    if (e.outOfScope === true) return false;
    if (groups.has(e.groupId) && own.includes(e)) return true;
    const ref = hotHeat.get(e.groupId) ?? 0;
    return ref > 0 && e.heat >= ref;
  });
}

/** How early a wave was seen, in milliseconds; null where it cannot be told. */
export interface LeadTimes {
  /** L1: from the topic's first echo to forming. Null while it never formed. */
  toWave: number | null;
  /**
   * L2: from the topic's first echo to its first echo from a media group.
   * Null when no media group has it yet; 0 when the media had it first.
   */
  toMedia: number | null;
}

export function leadTimes(
  echoes: readonly EchoLike[],
  formedAt: number | null,
  mediaGroups: readonly string[],
): LeadTimes {
  const seen = echoes.map((e) => e.firstSeenAt);
  if (seen.length === 0) return { toWave: null, toMedia: null };
  const first = Math.min(...seen);
  const media = new Set(mediaGroups);
  const inMedia = echoes.filter((e) => media.has(e.groupId)).map((e) => e.firstSeenAt);
  return {
    toWave: formedAt === null ? null : Math.max(0, formedAt - first),
    toMedia: inMedia.length === 0 ? null : Math.min(...inMedia) - first,
  };
}

/** The median of `values` (the mean of the middle two for an even count); null when empty. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}
