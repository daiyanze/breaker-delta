/**
 * The site's adapter to radar's event model (ADR 0038). No rule lives
 * here: it maps the site's echoes to radar's observations and the site's
 * settings to radar's `Params`, and re-exports the radar functions the
 * pipeline and the query layer call. Every state, score and delivery
 * decision is radar's.
 */
import type { GroupLabels, Settings } from "@bd/contracts";
import { type Params, ParamsOverride, resolveParams } from "@breakerdelta/radar/contracts";
import { type Obs, type ParticipantRule, participantOf } from "@breakerdelta/radar/core";

export type { Params } from "@breakerdelta/radar/contracts";
export {
  DAY,
  type DeliverableEvent,
  type Delivered,
  digest,
  type EventEval,
  type EventInput,
  evaluate,
  HOUR,
  nextRevision,
  type Obs,
  rankWaves,
  sourceHeatReferences,
} from "@breakerdelta/radar/core";

/** An echo as the compute step reads it, at one slot. */
export interface RadarEcho {
  id: string;
  groupId: string;
  url: string;
  title: string;
  /** The source's own excerpt; null when it gives none. */
  excerpt: string | null;
  /** When the source dated it; null when it did not. */
  publishedAt: number | null;
  firstSeenAt: number;
  /** The heat of its latest metrics row at the slot; 0 when none. */
  heat: number;
  /** The assign model's scope (#655); `block` is off scope. */
  scope: "pass" | "block" | "unknown" | null;
}

/** What the adapter needs to know about an echo's fetch group. */
export interface RadarGroup {
  labels: GroupLabels;
  /** How its echoes are keyed as participants (#658). */
  participant: ParticipantRule;
}

/**
 * An echo as one of radar's observations (ADR 0038, section 2), or null
 * when the assign model judged it off scope: radar's engine never puts an
 * irrelevant item in an event. `role` is the `groupRoles` setting's value
 * for the group when it names one, the group's label otherwise. A group
 * that is not listed counts as one participant, itself, with the labels
 * the caller gives for unknown groups.
 */
export function toObs(echo: RadarEcho, group: RadarGroup, role?: GroupLabels["role"]): Obs | null {
  if (echo.scope === "block") return null;
  return {
    item: echo.id,
    url: echo.url,
    title: echo.title,
    text: echo.excerpt ?? "",
    source: echo.groupId,
    tier: group.labels.tier,
    kind: group.labels.kind,
    role: role ?? group.labels.role,
    participant: participantOf(
      { groupId: echo.groupId, url: echo.url, title: echo.title },
      group.participant,
    ),
    outlinks: [],
    hits: Math.max(0, echo.heat),
    publishedAt: echo.publishedAt ?? echo.firstSeenAt,
    firstSeenAt: echo.firstSeenAt,
  };
}

/** The site's settings that map to radar `Params` (ADR 0038, section 3). */
export type RadarSettings = Pick<
  Settings,
  | "waveThreshold"
  | "attentionThreshold"
  | "attentionWeights"
  | "halfLifeHours"
  | "heatNormalisation"
  | "heatReferencePercentile"
  | "roleWeights"
  | "momentumHours"
  | "risingNewParticipants"
  | "staleHours"
  | "radarParams"
>;

/**
 * radar's defaults, then the site's settings that mean the same thing,
 * then `radarParams`. Throws radar's error when `radarParams` names a key
 * radar does not know or a value out of its range.
 */
export function toParams(settings: RadarSettings): Params {
  const overrides = ParamsOverride.parse(settings.radarParams);
  return resolveParams({
    waveParticipants: settings.waveThreshold,
    attentionThreshold: settings.attentionThreshold,
    attentionWeights: settings.attentionWeights,
    heatHalfLifeHours: settings.halfLifeHours,
    heatNormalisation: settings.heatNormalisation === "group" ? "source" : "none",
    heatReferencePercentile: settings.heatReferencePercentile,
    roleWeights: settings.roleWeights,
    momentumHours: settings.momentumHours,
    risingNewParticipants: settings.risingNewParticipants,
    staleHours: settings.staleHours,
    ...overrides,
  });
}

/**
 * radar's state as one of v2's three (ADR 0038, section 6), for the
 * `wave_points` and `topics.state` columns once radar decides: a wave is
 * up; an event that was a wave and ebbed or closed is flat; anything else,
 * a resonance or an event that ebbed before it was ever a wave, is an echo.
 */
export function v2State(
  state: "echo" | "resonance" | "wave" | "ebb" | "closed",
  waveAt: number | null,
): "echo" | "up" | "flat" {
  if (state === "wave") return "up";
  return waveAt !== null && (state === "ebb" || state === "closed") ? "flat" : "echo";
}
