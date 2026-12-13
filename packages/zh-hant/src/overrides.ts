/**
 * Phrases OpenCC's Taiwan conversion (`s2twp`) gets wrong for this site,
 * proofread by hand (ADR 0032). Each names the Simplified phrase as the
 * model or a string table writes it, and the Traditional phrase it must
 * become. A longer phrase wins over a shorter one inside it.
 *
 * Add a row when a conversion is wrong; say why, so the next reader can
 * tell a rule from a slip. A row changes only text converted after it:
 * rows already written stay as they are (invariant 4).
 */
export interface Override {
  /** Simplified, as written. */
  readonly hans: string;
  /** Traditional, Taiwan wording. */
  readonly hant: string;
  readonly why: string;
}

export const OVERRIDES: readonly Override[] = [
  {
    hans: "发布",
    hant: "發布",
    why: "s2twp turns it into 釋出, which in Taiwan is a software release; news announces (發布)",
  },
  {
    hans: "悉尼",
    hant: "雪梨",
    why: "the city is 雪梨 in Taiwan; s2twp leaves 悉尼",
  },
];
