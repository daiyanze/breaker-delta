/**
 * The lines of a read model that code writes (`reason`, a new wave's
 * `detail`, a correction's or withdrawal's note): the tables hold a code (`formed`, `new_echoes`) or numbers, and
 * the site words it per language (`docs/schema.md`). No model text and no
 * fetched text goes in, only numbers.
 */
import type { Language, LocalizedText } from "@bd/contracts";

const WORDS = {
  "reason.formed": {
    en: "Written when the wave formed.",
    zh: "成浪时撰写。",
    "zh-Hant": "成浪時撰寫。",
    ja: "波になった時に作成。",
  },
  "reason.new_echoes": {
    en: "Written again after new echoes.",
    zh: "有新的回波后重写。",
    "zh-Hant": "有新的回波後重寫。",
    ja: "新しいエコーの後に更新。",
  },
  "reason.rewrite": {
    en: "Written again.",
    zh: "重新撰写。",
    "zh-Hant": "重新撰寫。",
    ja: "書き直した。",
  },
  "change.wave_formed": {
    en: "Independent sources: {count}.",
    zh: "独立来源：{count} 个。",
    "zh-Hant": "獨立來源：{count} 個。",
    ja: "独立した情報源: {count}。",
  },
  "change.wave_formed.plain": {
    en: "It became a wave.",
    zh: "已成浪。",
    "zh-Hant": "已成浪。",
    ja: "波になった。",
  },
  "change.corrected": {
    en: "The summary was corrected.",
    zh: "摘要已更正。",
    "zh-Hant": "摘要已更正。",
    ja: "要約を訂正した。",
  },
  "change.withdrawn": {
    en: "We withdrew the summary.",
    zh: "我们撤回了摘要。",
    "zh-Hant": "我們撤回了摘要。",
    ja: "要約を取り下げた。",
  },
} as const satisfies Record<string, Record<Language, string>>;

export type WordKey = keyof typeof WORDS;
export const WORD_KEYS = Object.keys(WORDS) as WordKey[];

/** A line in each of `languages`; `{name}` is a value filled in. */
export function say(
  key: WordKey,
  languages: readonly Language[],
  values: Readonly<Record<string, number>> = {},
): LocalizedText[] {
  return languages.map((lang) => ({
    lang,
    text: WORDS[key][lang].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? "")),
  }));
}
