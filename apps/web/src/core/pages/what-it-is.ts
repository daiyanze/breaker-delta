/**
 * The sentence that says what the site is, with this site's numbers: how
 * often it reads its sources, how many independent sources make a wave,
 * and how many days later a call is checked. The About page's hero says
 * it, and the front page's masthead (#647), so a reader, a search engine
 * or an AI answer finds what the site is on its first page.
 */
import { SettingsSchema, type SiteMeta } from "@bd/contracts";
import type { Translate } from "../strings/index.ts";

/**
 * Independent sources that make a wave: the setting's default, as the read
 * contracts do not carry the setting.
 */
export const WAVE_THRESHOLD = SettingsSchema.shape.waveThreshold.parse(undefined);

/** How often the site reads its sources, as the sentence says it. */
export function every(minutes: number, t: Translate): string {
  return minutes === 60 ? t("about.every.hour") : t("about.every.minutes", { minutes });
}

export function whatItIs(
  meta: Pick<SiteMeta, "siteName" | "runIntervalMinutes" | "reviewWindowDays">,
  t: Translate,
): string {
  return t("about.text", {
    name: meta.siteName,
    every: every(meta.runIntervalMinutes, t),
    count: WAVE_THRESHOLD,
    days: meta.reviewWindowDays,
  });
}
