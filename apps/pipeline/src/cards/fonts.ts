/**
 * The share cards' fonts: static TTF files in `apps/pipeline/fonts`, made by
 * `scripts/build-card-fonts.ts` from the site's own Fraunces and Instrument
 * Sans and from Noto (SIL Open Font License, texts beside the files). The
 * engine reads no variable font and no woff2 (#274).
 *
 * Each file is a family of its own, named by its file: the engine picks a
 * font for each character by walking the families in order, and files that
 * share a name are mixed up.
 */
export const CARD_FONTS = [
  // The headline, the wordmark and the kicker. Fraunces changes its shapes
  // with the size (its optical size), as browsers apply it: one file for the
  // landscape card's headline (62) and one for the tall card's (108).
  "fraunces-900-large",
  "fraunces-900",
  "fraunces-900-ext",
  "fraunces-400-italic-kicker",
  // The digits of the wave height, at the optical size of large text.
  "fraunces-900-number",
  "noto-serif-sc-900",
  "noto-serif-tc-900",
  // The punctuation and full-width forms the Traditional file lacks.
  "noto-serif-tc-900-forms",
  "noto-serif-jp-900",
  "noto-serif-sc-500-kicker",
  "noto-serif-tc-500-kicker",
  "noto-serif-jp-500-kicker",
  // The edition line and the counts.
  "instrument-sans-600-edition",
  "instrument-sans-700-counts",
  "noto-sans-sc-600-edition",
  "noto-sans-sc-700-counts",
  "noto-sans-tc-600-edition",
  "noto-sans-tc-700-counts",
  "noto-sans-jp-600-edition",
  "noto-sans-jp-700-counts",
] as const;
export type CardFont = (typeof CARD_FONTS)[number];

/** The bytes of every font file. */
export type CardFontData = Readonly<Record<CardFont, ArrayBuffer>>;

/**
 * The families of a headline or a name, in the order each character is
 * looked up. `noto-serif-jp-900` holds the kana and the Japanese kanji whose
 * shape differs from the Chinese one or that the Chinese file lacks; a kanji
 * with one shape for both is in `noto-serif-sc-900` alone. So Japanese text
 * asks the Japanese file first, and all other text the Chinese one.
 * Traditional Chinese (`zh-Hant`, ADR 0032) asks `noto-serif-tc-900`, which
 * holds the common Traditional characters in their Taiwan shapes, in place of
 * the Simplified file, so no character takes a Mainland shape; the other two
 * never ask it (ADR 0022: a character a file lacks is drawn blank). `large` puts the Latin file for large text first.
 */
export function displayFonts(lang: string, large = false): CardFont[] {
  const ja = /^ja(-|$)/i.test(lang);
  const hant = /^zh-hant(-|$)/i.test(lang);
  return [
    ...(large ? (["fraunces-900-large"] as const) : []),
    "fraunces-900",
    "fraunces-900-ext",
    ...(ja
      ? (["noto-serif-jp-900", "noto-serif-sc-900"] as const)
      : hant
        ? (["noto-serif-tc-900", "noto-serif-tc-900-forms", "noto-serif-jp-900"] as const)
        : (["noto-serif-sc-900", "noto-serif-jp-900"] as const)),
  ];
}
