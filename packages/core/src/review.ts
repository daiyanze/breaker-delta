/**
 * The review rules (#79). The review run fetches outside evidence for a due
 * prediction and asks the model for a verdict that cites it by id; code
 * decides what may be evidence and when the model's outcome stands
 * (invariant 1).
 *
 * - **Never the system's own echoes.** An evidence item whose URL, once
 *   normalised (`normaliseUrl`), is the URL of an echo the system stored is
 *   left out before anything is stored or offered to the model. So is an
 *   item whose URL is not an http(s) URL. The model's answer may cite only
 *   the ids it was offered, so an echo id it names is dropped too.
 * - **Too little evidence: undetermined.** With fewer items offered than
 *   `reviewMinEvidence`, or fewer of them cited, the outcome is
 *   `undetermined`, whatever the model said. The reason is then code's own
 *   (`tooLittleEvidenceReason`), not the model's.
 */
import type { Language } from "@bd/contracts";
import { normaliseUrl } from "./url.ts";

/** The outcomes a verdict can have (`OutcomeSchema` in `@bd/contracts`). */
export type ReviewOutcome = "hit" | "partial" | "miss" | "undetermined";

/**
 * The candidates that may be evidence: those with an http(s) URL that is not
 * the URL of one of the system's own echoes, each URL replaced by its
 * normalised form, the first of each URL kept. `echoUrls` are the echoes'
 * URLs (stored normalised; normalised again here, so a raw one works too).
 */
export function withoutOwnEchoes<T extends { url: string }>(
  candidates: readonly T[],
  echoUrls: Iterable<string>,
): T[] {
  const own = new Set<string>();
  for (const u of echoUrls) {
    const n = normaliseUrl(u);
    if (n !== null) own.add(n);
  }
  const seen = new Set<string>();
  const out: T[] = [];
  for (const c of candidates) {
    const url = normaliseUrl(c.url);
    if (url === null || own.has(url) || seen.has(url)) continue;
    seen.add(url);
    out.push({ ...c, url });
  }
  return out;
}

/** What the model proposed: `VerdictResult` from `@bd/contracts`. */
export interface ProposedVerdict {
  result: ReviewOutcome;
  evidenceIds: readonly string[];
}

export interface DecidedVerdict {
  outcome: ReviewOutcome;
  /** The offered ids the model cited, each once, in the model's order. */
  evidenceIds: string[];
  /** True when the outcome is undetermined because of too little evidence. */
  tooLittle: boolean;
}

/**
 * The verdict code stores. `offered` is the evidence ids the model was given
 * (after `withoutOwnEchoes`); `proposed` is its answer, or null when it was
 * not asked because too little was offered.
 */
export function decideVerdict(
  offered: readonly string[],
  proposed: ProposedVerdict | null,
  minEvidence: number,
): DecidedVerdict {
  const min = Math.max(1, minEvidence);
  const allowed = new Set(offered);
  const cited = [...new Set(proposed?.evidenceIds ?? [])].filter((id) => allowed.has(id));
  if (proposed === null || allowed.size < min || cited.length < min) {
    return { outcome: "undetermined", evidenceIds: cited, tooLittle: true };
  }
  return { outcome: proposed.result, evidenceIds: cited, tooLittle: false };
}

/** Whether the model is worth asking: enough evidence was offered. */
export function enoughEvidence(offered: number, minEvidence: number): boolean {
  return offered >= Math.max(1, minEvidence);
}

const TOO_LITTLE: Record<Language, (found: number, min: number) => string> = {
  en: (found, min) =>
    `Too little outside evidence to decide: ${found} item(s) found or cited, ${min} needed.`,
  zh: (found, min) => `外部证据不足,无法判定:找到或引用 ${found} 条,需要 ${min} 条。`,
  ja: (found, min) =>
    `判定に足る外部の証拠がありません。見つかった、または引用されたのは ${found} 件で、${min} 件が必要です。`,
};

/** Code's reason for an undetermined verdict with too little evidence, in one language. */
export function tooLittleEvidenceReason(
  lang: Language,
  found: number,
  minEvidence: number,
): string {
  return TOO_LITTLE[lang](found, Math.max(1, minEvidence));
}
