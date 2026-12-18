/**
 * The site's wording for the "unverified" label (ADR 0006, #47). The rule
 * that decides it (`isUnverified`) is in `@breakerdelta/radar/topic`; only
 * the text, which belongs to the site, is here.
 */
import { type Language, UNVERIFIED_WORDING } from "@bd/contracts";

/** The "unverified" label and note in one language, with the threshold filled in. */
export function unverifiedWording(
  lang: Language,
  minFirstHandSources: number,
): { label: string; note: string } {
  const w = UNVERIFIED_WORDING[lang];
  return { label: w.label, note: w.note.replaceAll("{min}", String(minFirstHandSources)) };
}
