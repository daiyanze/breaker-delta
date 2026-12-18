/** Enums shared by the model contracts and the read contracts. */
import { z } from "zod";

/**
 * The languages the site can be published in. `zh` is Simplified Chinese:
 * stored rows, settings and the summary prompt say `zh`. `zh-Hant` is
 * Traditional Chinese, converted from `zh` by code, never written by the
 * model (ADR 0032).
 */
export const LanguageSchema = z.enum(["en", "zh", "zh-Hant", "ja"]);
export type Language = z.infer<typeof LanguageSchema>;

/**
 * The languages a model writes in: every language. Traditional Chinese is
 * written by the model in Taiwan's wording (owner, 2026-12-14); code
 * converts it from `zh` only for a summary written without it (ADR 0032).
 */
export const ModelLanguageSchema = LanguageSchema;
export type ModelLanguage = z.infer<typeof ModelLanguageSchema>;

/**
 * Each language's BCP 47 tag, as readers and search engines see it: in
 * `<html lang>`, `hreflang` and, in lower case, the URL prefix (ADR 0032).
 * The code `zh` names Simplified Chinese by its script.
 */
export const LANGUAGE_TAGS = {
  en: "en",
  zh: "zh-Hans",
  "zh-Hant": "zh-Hant",
  ja: "ja",
} as const satisfies { readonly [L in Language]: string };

/** The most days `editionDays` can be, and so the most an `EditionList` names. */
export const EDITION_DAYS_MAX = 30;

/** Kinds of rows in the change feed (ADR 0014). */
export const ChangeTypeSchema = z.enum([
  "wave_formed",
  "wave_rising",
  "summary_updated",
  "corrected",
  "withdrawn",
  "verdict",
  "went_flat",
]);
export type ChangeType = z.infer<typeof ChangeTypeSchema>;

/**
 * A radar event's state (ADR 0038): radar's state machine
 * `echo -> resonance -> wave -> ebb -> closed`, computed by
 * `@breakerdelta/radar`'s `evaluate`, never by a model. One topic is one
 * event. The site words them 回声, 共鸣, 浪, 退潮 and 关闭.
 */
export const EventStateSchema = z.enum(["echo", "resonance", "wave", "ebb", "closed"]);
export type EventState = z.infer<typeof EventStateSchema>;

/**
 * Which rules decide the board (ADR 0038, section 6). `v2`: the site's
 * topic rules (ADR 0035 to 0037), radar's computed beside them in shadow.
 * `radar`: radar's event model decides.
 */
export const WaveAlgorithmSchema = z.enum(["v2", "radar"]);
export type WaveAlgorithm = z.infer<typeof WaveAlgorithmSchema>;
