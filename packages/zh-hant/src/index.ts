/**
 * Simplified Chinese to Traditional Chinese with Taiwan wording (ADR 0032):
 * OpenCC's `s2twp` conversion (opencc-js, the `cn2t` dictionaries), then the
 * hand-proofread overrides in `overrides.ts`. Pure: no IO, no clock.
 *
 * Simplified is the only source. The pipeline converts what the model wrote
 * and adds the result as a new row; scripts convert the fixed text (string
 * tables, the docs) into generated files. The web Worker never imports this
 * package, so it does not carry the dictionaries.
 */
import { Converter } from "opencc-js/cn2t";
import { OVERRIDES, type Override } from "./overrides.ts";

export { OVERRIDES, type Override } from "./overrides.ts";

const s2twp = Converter({ from: "cn", to: "twp" });

/** The overrides, longest first, so a phrase wins over a shorter one inside it. */
const BY_LENGTH = [...OVERRIDES].sort((a, b) => b.hans.length - a.hans.length);

/**
 * Marks an override's place while OpenCC converts the rest. Characters from
 * Unicode's private use area, which no dictionary maps; text that already
 * holds one is converted without the overrides rather than mixed up.
 */
const MARK = "";
const mark = (i: number) => `${MARK}${String.fromCharCode(0xe000 + i)}${MARK}`;
const MARKED = new RegExp(`${MARK}([\\uE000-\\uF8FE])${MARK}`, "g");

/** `simplified` in Traditional Chinese, Taiwan wording, with the overrides applied. */
export function toTraditional(
  simplified: string,
  overrides: readonly Override[] = BY_LENGTH,
): string {
  if (simplified.includes(MARK)) return s2twp(simplified);
  const kept: string[] = [];
  let text = simplified;
  for (const o of overrides === BY_LENGTH ? overrides : longestFirst(overrides)) {
    if (!text.includes(o.hans)) continue;
    text = text.split(o.hans).join(mark(kept.length));
    kept.push(o.hant);
  }
  return s2twp(text).replace(MARKED, (_, c: string) => kept[c.charCodeAt(0) - 0xe000] ?? "");
}

function longestFirst(overrides: readonly Override[]): readonly Override[] {
  return [...overrides].sort((a, b) => b.hans.length - a.hans.length);
}
