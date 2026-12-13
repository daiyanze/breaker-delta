/**
 * The self-hosted font files and their `@font-face` rules. The files are in
 * `apps/web/public/fonts`, with their licences. The Chinese and Japanese
 * pages' Noto Serif files (#147, #376) are in its `noto` folder, listed in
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
  /**
   * Preloaded: a Latin file the pages use from the first line. A Chinese or
   * Japanese page leaves out the italic one (`preloadedFonts`).
   */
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
export const CJK_LANGUAGES = ["zh", "zh-Hant", "ja"] as const;
export type CjkLanguage = (typeof CJK_LANGUAGES)[number];

/**
 * A page language's tag for `<html lang>` where it is not the code itself:
 * the code `zh` is Simplified Chinese, `zh-Hans` (ADR 0032). The same as
 * `LANGUAGE_TAGS` in `@bd/contracts`, which this layer may not import; a
 * test in `apps/web` keeps the two equal.
 */
export const HTML_LANG: Readonly<Record<string, string>> = { zh: "zh-Hans" };

/** Whether a page in `lang` is set in Chinese or Japanese type. */
export function isCjk(lang: string): lang is CjkLanguage {
  return (CJK_LANGUAGES as readonly string[]).includes(lang);
}

/**
 * The files a page in `lang` preloads (#141). An English page preloads every
 * file marked `preload`. A Chinese or Japanese page leaves out the italic
 * Fraunces file: its own type is upright where English is italic (weight 500
 * instead, design system README "中文和日文页面"), so its first screen sets
 * at most a few digits in that face (the index's ranks on desktop), while
 * the page already loads its font faces' stylesheet before the first paint.
 * On a slow phone network the italic file's 80 KB took bandwidth from the
 * stylesheets, and the lead headline showed about 300 ms later than on the
 * English page. Not preloaded, the italic face still loads when a page uses
 * it, and comes in if it is ready within the short block period.
 */
export function preloadedFonts(lang: string): readonly FontFile[] {
  return FONT_FILES.filter((f) => f.preload && !(isCjk(lang) && f.style === "italic"));
}

/** One Noto slice: a family's characters in one range, for one page language. */
export interface CjkFontFile {
  /** Under `/fonts/`: `noto/<name>.woff2`. */
  file: string;
  family: "Noto Serif SC" | "Noto Serif TC" | "Noto Serif JP";
  lang: CjkLanguage;
  /** The variable font's weight axis, as `font-weight` takes it. */
  weight: string;
  unicodeRange: string;
}

/**
 * Each CJK page language's families after the English ones: `display` the
 * self-hosted Noto Serif, `body` the system's own sans (#376), named in the
 * order the platforms carry them: macOS and iOS, then Android and Linux
 * (Noto Sans CJK, Source Han Sans), then Windows. Running text touched most
 * of a downloaded sans's slices, about a third of a first visit's weight, so
 * body text takes the face the reader's device already has.
 */
const CJK: { readonly [L in CjkLanguage]: { display: string; body: string } } = {
  zh: {
    display: '"Noto Serif SC"',
    body: '"PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Source Han Sans SC", "Microsoft YaHei"',
  },
  // Traditional Chinese (ADR 0032): Taiwan's faces. Its rule comes after
  // Simplified's in `tokensCss`, since `:lang(zh)` matches it too.
  "zh-Hant": {
    display: '"Noto Serif TC"',
    body: '"PingFang TC", "Noto Sans CJK TC", "Source Han Sans TC", "Microsoft JhengHei"',
  },
  ja: {
    display: '"Noto Serif JP"',
    body: '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans CJK JP", "Source Han Sans JP", "Yu Gothic", Meiryo',
  },
};

/**
 * The two families of a Chinese or Japanese page: the English stack with the
 * language's families second, so Latin letters and every number stay in
 * Fraunces or Instrument Sans (design system README: "Fraunces（拉丁字母和所有
 * 数字）加 Noto Serif SC 或 Noto Serif JP"). Han and kana come from Noto Serif in
 * headlines and from the system's sans in body text. A slice that is not
 * loaded falls to the generic family, which the browser picks by the page's
 * language, so the text is readable while fonts load.
 */
export function cjkFamilies(lang: CjkLanguage): { display: string; body: string } {
  const second = (stack: string, families: string) =>
    stack.replace(/^("[^"]+"), /, `$1, ${families}, `);
  return {
    display: second(FAMILIES.display, CJK[lang].display),
    body: second(FAMILIES.body, CJK[lang].body),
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
