/**
 * The attention gate (#675, v2 wave algorithm #679). The model reads a
 * topic's echoes and gives its content type and five axes, 0 to 10 each
 * (`AttentionResultSchema`); code alone turns them into a score and decides
 * (invariant 1). The score is a gate only: it never enters height or rank
 * (owner, 2026-12-15). Weights and the scoring rules follow AIHOT
 * (github.com/KKKKhazix/AIHOT, MIT): a weighted sum per content type, and
 * a second, independent vote when the first lands near the threshold.
 */
import type { AttentionResult, Settings } from "@bd/contracts";
import { ATTENTION_AXES } from "@bd/contracts";

export type AttentionWeights = Settings["attentionWeights"];

/**
 * The score of one vote, 0 to 100: the sum over the axes of the type's
 * weight times the model's value. A row of weights sums to 10 and a value is
 * at most 10, so it is a whole number from 0 to 100.
 */
export function attentionScore(result: AttentionResult, weights: AttentionWeights): number {
  const row = weights[result.type];
  let sum = 0;
  for (const axis of ATTENTION_AXES) sum += row[axis] * result.axes[axis];
  return Math.max(0, Math.min(100, Math.round(sum)));
}

/** Whether a first score is close enough to the threshold to need a second, independent vote. */
export function needsSecondVote(first: number, threshold: number, band: number): boolean {
  return Math.abs(first - threshold) <= band;
}

/** A round's score from its votes: the floor of their mean. Null with no vote. */
export function roundScore(votes: readonly number[]): number | null {
  if (votes.length === 0) return null;
  return Math.floor(votes.reduce((a, b) => a + b, 0) / votes.length);
}

/**
 * Whether a topic not yet a wave needs a scoring round now: it has
 * `threshold` participants or more, and it was never scored, or its
 * participants have doubled since the round it has (`scoredAt`).
 */
export function needsAttention(
  participants: number,
  scoredAt: number | null,
  threshold: number,
): boolean {
  if (participants < threshold) return false;
  return scoredAt === null || participants >= 2 * scoredAt;
}

/**
 * Whether the gate lets a topic form: always with `threshold` 0 (no gate);
 * otherwise only with a score at or above it. No score yet holds it back.
 */
export function passesAttention(score: number | null | undefined, threshold: number): boolean {
  if (threshold <= 0) return true;
  return score !== null && score !== undefined && score >= threshold;
}
