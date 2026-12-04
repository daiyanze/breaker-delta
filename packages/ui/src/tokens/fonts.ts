/**
 * The self-hosted font files and their `@font-face` rules. The files are in
 * `apps/web/public/fonts`, with their licences. The Chinese and Japanese
 * pages' Noto files (#147) are in its `noto` folder, listed in
 * `cjk-fonts.gen.ts`, and their faces are in a stylesheet of their own that
 * only those pages link, so the English page names no Noto file at all.
 */
import { CJK_FONT_FILES } from "./cjk-fonts.gen.ts";
import { FAMILIES } from "./tokens.gen.ts";

export { CJK_FONT_FILES };

/** One self-hosted font file. Served at `<base>/<file>` by both adapters. */
export interface FontFile {
  file: string;
  family: "Fraunces" | "Instrument Sans";
  style: "normal" | "italic";
  weight: string;
  unicodeRange: string;
  /** Preloaded on every page: the Latin files the pages use from the first line. */
  preload: boolean;
}

// The subsets Google Fonts serves for these families (SIL Open Font License).
const LATIN =
  "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, " +
  "U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";
const LATIN_EXT =
  "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, " +
  "U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, " +
  "U+2C60-2C7F, U+A720-A7FF";

export const FONT_FILES: readonly FontFile[] = [
  {
    file: "fraunces-latin.woff2",
    family: "Fraunces",
    style: "normal",
    weight: "400 900",
    unicodeRange: LATIN,
    preload: true,
  },
  {
    file: "fraunces-latin-ext.woff2",
    family: "Fraunces",
    style: "normal",
    weight: "400 900",
    unicodeRange: LATIN_EXT,
    preload: false,
  },
  {
    file: "fraunces-italic-latin.woff2",
    family: "Fraunces",
    style: "italic",
    weight: "400 900",
    unicodeRange: LATIN,
    preload: true,
  },
  {
    file: "fraunces-italic-latin-ext.woff2",
    family: "Fraunces",
    style: "italic",
    weight: "400 900",
    unicodeRange: LATIN_EXT,
    preload: false,
  },
  {
    file: "instrument-sans-latin.woff2",
    family: "Instrument Sans",
    style: "normal",
    weight: "400 700",
    unicodeRange: LATIN,
    preload: true,
  },
  {
    file: "instrument-sans-latin-ext.woff2",
    family: "Instrument Sans",
    style: "normal",
    weight: "400 700",
    unicodeRange: LATIN_EXT,
    preload: false,
  },
];

/**
 * One `@font-face` per file, with the files at `<base>/<file>`.
 * `font-display: optional`: a font that is not ready within the short block
 * period is not swapped in later, so text never reflows while fonts load.
 * The page's preloads make it ready on almost every load.
 */
export function fontFaceCss(base: string): string {
  return FONT_FILES.map(
    (f) =>
      `@font-face{font-family:"${f.family}";font-style:${f.style};font-weight:${f.weight};` +
      `font-display:optional;src:url(${base}/${f.file}) format("woff2");unicode-range:${f.unicodeRange}}`,
  ).join("\n");
}

/** The page languages set in Chinese or Japanese type (design system README, "中文和日文页面"). */
export const CJK_LANGUAGES = ["zh", "ja"] as const;
export type CjkLanguage = (typeof CJK_LANGUAGES)[number];

/** Whether a page in `lang` is set in Chinese or Japanese type. */
export function isCjk(lang: string): lang is CjkLanguage {
  return (CJK_LANGUAGES as readonly string[]).includes(lang);
}

/** One Noto slice: a family's characters in one range, for one page language. */
export interface CjkFontFile {
  /** Under `/fonts/`: `noto/<name>.woff2`. */
  file: string;
  family: "Noto Serif SC" | "Noto Sans SC" | "Noto Serif JP" | "Noto Sans JP";
  lang: CjkLanguage;
  /** The variable font's weight axis, as `font-weight` takes it. */
  weight: string;
  unicodeRange: string;
}

/** Each CJK page language's Noto families: `display` with the serif, `body` with the sans. */
const NOTO: { readonly [L in CjkLanguage]: { display: string; body: string } } = {
  zh: { display: "Noto Serif SC", body: "Noto Sans SC" },
  ja: { display: "Noto Serif JP", body: "Noto Sans JP" },
};

/**
 * The two families of a Chinese or Japanese page: the English stack with the
 * language's Noto family second, so Latin letters and every number stay in
 * Fraunces or Instrument Sans and Han and kana come from Noto (design system
 * README: "Fraunces（拉丁字母和所有数字）加 Noto Serif SC 或 Noto Serif JP"). A
 * slice that is not loaded falls to the generic family, which the browser
 * picks by the page's language, so the text is readable while fonts load.
 */
export function cjkFamilies(lang: CjkLanguage): { display: string; body: string } {
  const second = (stack: string, family: string) =>
    stack.replace(/^("[^"]+"), /, `$1, "${family}", `);
  return {
    display: second(FAMILIES.display, NOTO[lang].display),
    body: second(FAMILIES.body, NOTO[lang].body),
  };
}

/**
 * The faces of one CJK language's Noto slices, with the files at
 * `<base>/<file>`. `font-display: optional` like the Latin faces: a slice
 * that comes late is not swapped in, so the text never reflows; the next
 * page takes it from the cache.
 */
export function cjkFontFaceCss(base: string, lang: CjkLanguage): string {
  return CJK_FONT_FILES.filter((f) => f.lang === lang)
    .map(
      (f) =>
        `@font-face{font-family:"${f.family}";font-style:normal;font-weight:${f.weight};` +
        `font-display:optional;src:url(${base}/${f.file}) format("woff2");unicode-range:${f.unicodeRange}}`,
    )
    .join("\n");
}
