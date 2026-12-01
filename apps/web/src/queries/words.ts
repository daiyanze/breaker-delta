/**
 * The lines of a read model that code writes (`reason`, a change's
 * `detail`): the tables hold a code (`formed`, `new_echoes`) or numbers, and
 * the site words it per language (`docs/schema.md`). No model text and no
 * fetched text goes in, only numbers.
 */
import type { Language, LocalizedText } from "@bd/contracts";

const WORDS = {
  "reason.formed": {
    en: "Written when the wave formed.",
    zh: "成浪时撰写。",
    ja: "波になった時に作成。",
  },
  "reason.new_echoes": {
    en: "Written again after new echoes.",
    zh: "有新的回波后重写。",
    ja: "新しいエコーの後に更新。",
  },
  "reason.rewrite": {
    en: "Written again.",
    zh: "重新撰写。",
    ja: "書き直した。",
  },
  "change.wave_formed": {
    en: "Independent sources: {count}.",
    zh: "独立来源：{count} 个。",
    ja: "独立した情報源: {count}。",
  },
  "change.wave_formed.plain": {
    en: "It became a wave.",
    zh: "已成浪。",
    ja: "波になった。",
  },
  "change.wave_rising": {
    en: "Up from {from} to {to} in 24 hours.",
    zh: "24 小时内从 {from} 升到 {to}。",
    ja: "24 時間で {from} から {to} に上昇。",
  },
  "change.wave_rising.plain": {
    en: "Rising over the last 24 hours.",
    zh: "24 小时内上升。",
    ja: "24 時間で上昇。",
  },
  "change.summary_updated": {
    en: "Version {version}.",
    zh: "第 {version} 版。",
    ja: "第 {version} 版。",
  },
  "change.summary_updated.plain": {
    en: "The summary has a new version.",
    zh: "摘要有了新版本。",
    ja: "要約が更新された。",
  },
  "change.went_flat": {
    en: "Left the front page after going quiet. Its page stays.",
    zh: "平静下来后离开头版，页面保留。",
    ja: "動きがなくなり一面を離れた。ページは残る。",
  },
  "change.corrected": {
    en: "The summary was corrected.",
    zh: "摘要已更正。",
    ja: "要約を訂正した。",
  },
  "change.withdrawn": {
    en: "We withdrew the summary.",
    zh: "我们撤回了摘要。",
    ja: "要約を取り下げた。",
  },
  "change.verdict.hit": {
    en: "Our call was a hit.",
    zh: "我们的判断命中。",
    ja: "予測は的中。",
  },
  "change.verdict.partial": {
    en: "Our call was partly right.",
    zh: "我们的判断部分命中。",
    ja: "予測は一部的中。",
  },
  "change.verdict.miss": {
    en: "Our call was a miss.",
    zh: "我们的判断落空。",
    ja: "予測は外れた。",
  },
  "change.verdict.undetermined": {
    en: "Our call could not be decided.",
    zh: "我们的判断无法裁定。",
    ja: "予測は判定できなかった。",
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
