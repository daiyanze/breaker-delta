/**
 * The landing page's string tables (ADR 0026, section 6; #482), one per
 * language, with the same keys, and a translator as the site's
 * (`apps/web/src/core/strings/index.ts`): `{name}` in a text is filled from
 * the values given.
 */
import type { Language } from "@bd/contracts";
import { en } from "./en.ts";
import { ja } from "./ja.ts";
import { zh } from "./zh.ts";
import { zhHant } from "./zh-hant.gen.ts";

export type StringKey = keyof typeof en;
export type Table = { readonly [K in StringKey]: string };

export const STRINGS: { readonly [L in Language]: Table } = { en, zh, "zh-Hant": zhHant, ja };

/** Each language's name in itself, for the language menu (the site's `LANGUAGE_NAMES`). */
export const LANGUAGE_NAMES: { readonly [L in Language]: string } = {
  en: "English",
  zh: "简体中文",
  "zh-Hant": "繁體中文",
  ja: "日本語",
};

/** The product's local name beside the wordmark, as the site's `LOCAL_NAMES`. */
export const LOCAL_NAMES: {
  readonly [L in Language]?: { readonly text: string; readonly reading?: string };
} = {
  zh: { text: "浪尖" },
  "zh-Hant": { text: "浪尖" },
  ja: { text: "波頭", reading: "なみがしら" },
};

type Names<S extends string> = S extends `${string}{${infer N}}${infer Rest}`
  ? N | Names<Rest>
  : never;

/** The values a key needs: none, or one per `{name}` in its English text. */
type Values<K extends StringKey> = [Names<(typeof en)[K]>] extends [never]
  ? []
  : [values: { readonly [N in Names<(typeof en)[K]>]: string | number }];

export type Translate = <K extends StringKey>(key: K, ...values: Values<K>) => string;

/** The strings of `lang`, with each `{name}` filled in from `values`. */
export function translator(lang: Language): Translate {
  const table = STRINGS[lang];
  return (key, ...[values]) => {
    const text: string = table[key];
    if (values === undefined) return text;
    const filled = values as Readonly<Record<string, string | number>>;
    return text.replace(/\{(\w+)\}/g, (all, name: string) =>
      name in filled ? String(filled[name]) : all,
    );
  };
}
