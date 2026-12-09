/**
 * The few words the landing page has before its string tables (#482), in
 * each language. Each is the site's own (`apps/web/src/core/strings/`),
 * word for word, under the same key.
 */
import type { Language } from "@bd/contracts";

export const WORDS = {
  en: {
    "skip.main": "Skip to content",
    "notFound.page": "Not found",
    "notFound.home": "Go to the front page",
  },
  zh: { "skip.main": "跳到正文", "notFound.page": "找不到页面", "notFound.home": "去头版" },
  ja: {
    "skip.main": "本文へスキップ",
    "notFound.page": "見つかりません",
    "notFound.home": "一面へ",
  },
} as const satisfies Record<Language, Record<string, string>>;

export type WordKey = keyof (typeof WORDS)["en"];
export const word = (lang: Language, key: WordKey): string => WORDS[lang][key];
