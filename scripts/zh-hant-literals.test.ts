/**
 * The Traditional Chinese written into the code next to the Simplified
 * (ADR 0032): each `"zh-Hant"` value is what `@bd/zh-hant` makes of its
 * `zh` sibling, so a change to a Simplified word that leaves the Traditional
 * one behind fails here. A word the converter gets wrong is fixed in its
 * overrides table, not here. The generated string tables have their own
 * check (`generate-zh-hant.test.ts`).
 */
import { expect, test } from "bun:test";
import { BEATS } from "../apps/landing/src/core/beats.ts";
import { CARD_WORDS } from "../apps/pipeline/src/cards/text.ts";
import { MAIL_STRINGS } from "../apps/pipeline/src/core/mail-strings.ts";
import { LAUNCH_GROUPS } from "../apps/pipeline/src/sources/launch-groups.ts";
import { UNVERIFIED_WORDING } from "../packages/contracts/src/read.ts";
import { say, WORD_KEYS } from "../packages/queries/src/words.ts";
import { toTraditional } from "../packages/zh-hant/src/index.ts";

/** What a function value is called with: numbers, which every one takes or ignores. */
const ARGS = [7, 3, 11] as const;

/** Each pair of a `zh` value and its `zh-Hant` sibling under `value`, with where it is. */
function pairs(value: unknown, at: string, out: [string, unknown, unknown][] = []) {
  if (value === null || typeof value !== "object") return out;
  const o = value as Record<string, unknown>;
  if ("zh" in o || "zh-Hant" in o) out.push([at, o.zh, o["zh-Hant"]]);
  for (const [key, child] of Object.entries(o)) pairs(child, `${at}.${key}`, out);
  return out;
}

/** A value as text: a string as it is, a function by what it returns. */
function text(value: unknown): string {
  if (typeof value === "function") return String(value(...ARGS));
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** The read model's lines, read through `say` since their table is not exported. */
const WORDS = Object.fromEntries(
  WORD_KEYS.map((key) => [
    key,
    Object.fromEntries(say(key, ["zh", "zh-Hant"]).map((l) => [l.lang, l.text])),
  ]),
);

const TABLES = { BEATS, CARD_WORDS, LAUNCH_GROUPS, MAIL_STRINGS, UNVERIFIED_WORDING, WORDS };

test("every zh-Hant word is the converter's Traditional of its zh word", () => {
  let checked = 0;
  for (const [name, table] of Object.entries(TABLES)) {
    for (const [at, zh, hant] of pairs(table, name)) {
      if (typeof zh === "object" && zh !== null) {
        // A table per language: its own entries are compared one by one.
        for (const [key, value] of Object.entries(zh)) {
          const other = (hant as Record<string, unknown> | undefined)?.[key];
          expect([`${at}.${key}`, text(other)]).toEqual([
            `${at}.${key}`,
            toTraditional(text(value)),
          ]);
          checked++;
        }
        continue;
      }
      expect([at, text(hant)]).toEqual([at, toTraditional(text(zh))]);
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(40);
});
