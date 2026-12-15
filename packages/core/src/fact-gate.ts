/**
 * The fact gate (ADR 0006, #47). Code decides whether a published summary
 * carries the "unverified" label (invariant 1): the model only flags risks,
 * and code counts the first-hand sources among the echoes the summary cites.
 *
 * - **High risk.** A summary is high-risk when its flags name someone (a
 *   person or a company) and one of the events ADR 0006 lists: an
 *   appointment or dismissal, a lawsuit, an accident or casualty. A name
 *   alone, or an event with no one named, is not high-risk.
 * - **First-hand sources.** Counted per fetch group, as independent sources
 *   are (invariant 3): the distinct groups, among the summary's evidence
 *   echoes, whose tier is `first_hand`. A bundle group counts once.
 * - **Unverified.** High-risk with fewer first-hand sources than
 *   `factGateFirstHandSources`.
 */
import { type Language, type RiskFlag, UNVERIFIED_WORDING } from "@bd/contracts";

/** Flags that name someone. */
export const NAMED_RISK_FLAGS: readonly RiskFlag[] = ["named_person", "named_company"];
/** Flags for the events that make a named story high-risk. */
export const EVENT_RISK_FLAGS: readonly RiskFlag[] = [
  "appointment_or_dismissal",
  "lawsuit",
  "accident_or_casualty",
];

/** Whether a summary's flags make it high-risk: someone named, and one of the events. */
export function isHighRisk(flags: readonly RiskFlag[]): boolean {
  return (
    flags.some((f) => NAMED_RISK_FLAGS.includes(f)) &&
    flags.some((f) => EVENT_RISK_FLAGS.includes(f))
  );
}

/** One echo a summary cites, with what code knows about its fetch group. */
export interface EvidenceSource {
  groupId: string;
  /** True when the group's tier is first-hand (where things appear first). */
  firstHand: boolean;
}

/** First-hand sources among a summary's evidence, counted per fetch group. */
export function countFirstHandSources(evidence: readonly EvidenceSource[]): number {
  return new Set(evidence.filter((e) => e.firstHand).map((e) => e.groupId)).size;
}

/** Whether a summary is published with the "unverified" label. */
export function isUnverified(
  flags: readonly RiskFlag[],
  evidence: readonly EvidenceSource[],
  minFirstHandSources: number,
): boolean {
  return isHighRisk(flags) && countFirstHandSources(evidence) < minFirstHandSources;
}

/** The "unverified" label and note in one language, with the threshold filled in. */
export function unverifiedWording(
  lang: Language,
  minFirstHandSources: number,
): { label: string; note: string } {
  const w = UNVERIFIED_WORDING[lang];
  return { label: w.label, note: w.note.replaceAll("{min}", String(minFirstHandSources)) };
}

/**
 * Words written in capitals that are not names of their own, so a summary
 * may use them without a source spelling them out (#659). Matched without
 * regard to case.
 */
const COMMON_CAPITALS: ReadonlySet<string> = new Set([
  "ai",
  "agi",
  "api",
  "apis",
  "llm",
  "llms",
  "gpu",
  "gpus",
  "cpu",
  "cpus",
  "ceo",
  "cto",
  "cfo",
  "i",
]);

/** Lower case, full-width forms folded, so `ＧＰＴ` matches `gpt`. */
function fold(text: string): string {
  return text.normalize("NFKC").toLowerCase();
}

/** Whether `word` stands in `haystack` as a whole word (not inside a longer one). */
function hasWord(haystack: string, word: string): boolean {
  let at = haystack.indexOf(word);
  while (at !== -1) {
    const before = haystack[at - 1] ?? " ";
    const after = haystack[at + word.length] ?? " ";
    if (!/[\p{L}\p{N}]/u.test(before) && !/[\p{L}\p{N}]/u.test(after)) return true;
    at = haystack.indexOf(word, at + 1);
  }
  return false;
}

/** A number as compared: digits and the decimal point only, `1,200` as `1200`. */
function numberKey(text: string): string {
  return text.replace(/[,，]/g, "");
}

/** The numbers in `text`, as `numberKey`s. */
function numbersIn(text: string): Set<string> {
  return new Set([...text.matchAll(/\d[\d,，]*(?:\.\d+)?/g)].map((m) => numberKey(m[0])));
}

/** Text in Chinese or Japanese script, where every Latin word stands out. */
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
/**
 * A Latin-script word; a hyphen or dot joins the next part only when that
 * part has a capital or a digit (`GPT-5`, `Claude-3.5`), so `Anthropic-backed`
 * yields `Anthropic`.
 */
const WORD = /[A-Za-z][A-Za-z0-9]*(?:[-.](?=[A-Za-z0-9]*[A-Z0-9])[A-Za-z0-9]+)*/g;

/**
 * Names and figures in a summary's texts that none of its sources contains
 * (#659): the fact gate's second rule, after AIHOT's refusal of headlines
 * naming a company absent from the source. Pure; `sources` is what the
 * summary may rest on (the cited echoes' titles, excerpts and read pages).
 *
 * - **Names:** a Latin-script word with a capital, in a text, is a name
 *   when it has a capital or digit after its first letter (`OpenAI`,
 *   `GPT-5`), or stands inside a Chinese or Japanese text, or does not open
 *   a sentence. A word that only ever opens a sentence in English (`The`,
 *   `Experts`) cannot be told from an ordinary word and is not taken,
 *   unless the summary's texts use it as a name elsewhere: the Chinese and
 *   Japanese texts of the same summary usually name it again.
 *   `COMMON_CAPITALS` are never taken. A name counts as found when the
 *   sources hold it as a whole word, case aside, or hold it without a final
 *   `s` (`GPUs`).
 * - **Figures:** each number of three or more digits, or with a decimal
 *   point, or followed by `%`. Found when the sources hold the same number,
 *   thousands separators aside; `%` itself is not required.
 *
 * Returns the misses, each once, in the order they first appear. They are
 * the model's words: the caller keeps them out of logs and step outputs
 * (invariant 6).
 */
export function unsupportedFacts(texts: readonly string[], sources: string): string[] {
  const haystack = fold(sources);
  const sourceNumbers = numbersIn(haystack);
  const written = texts.map((t) => t.normalize("NFKC"));
  // Pass 1: the words used as names somewhere in the texts.
  const names = new Set<string>();
  const words = written.map((text) =>
    [...text.matchAll(WORD)].map((m) => {
      const word = m[0];
      const before = text.slice(0, m.index).trimEnd();
      const opens = before === "" || /[.!?:\n。！？：]$/.test(before);
      const capital = /^[A-Z]/.test(word);
      const inner = /[A-Z0-9]/.test(word.slice(1));
      if (inner || (capital && (CJK.test(text) || !opens))) names.add(word.toLowerCase());
      return { word, index: m.index, capital, inner };
    }),
  );
  // Pass 2: every name and figure in order of appearance.
  const misses: string[] = [];
  const miss = (term: string) => {
    if (!misses.includes(term)) misses.push(term);
  };
  for (const [i, text] of written.entries()) {
    const found: { index: number; term: string; ok: boolean }[] = [];
    for (const w of words[i] ?? []) {
      const lower = w.word.toLowerCase();
      if (!(w.capital || w.inner) || !names.has(lower) || COMMON_CAPITALS.has(lower)) continue;
      const ok =
        hasWord(haystack, lower) || (lower.endsWith("s") && hasWord(haystack, lower.slice(0, -1)));
      found.push({ index: w.index, term: w.word, ok });
    }
    for (const m of text.matchAll(/\d[\d,，]*(?:\.\d+)?%?/g)) {
      const figure = m[0];
      const key = numberKey(figure.replace(/%$/, ""));
      const digits = key.replace(/\./g, "").length;
      if (digits < 3 && !key.includes(".") && !figure.endsWith("%")) continue;
      found.push({ index: m.index, term: figure, ok: sourceNumbers.has(key) });
    }
    for (const f of found.sort((a, b) => a.index - b.index)) if (!f.ok) miss(f.term);
  }
  return misses;
}
