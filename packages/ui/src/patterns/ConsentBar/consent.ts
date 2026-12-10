/**
 * The cookie choice's rules (#155), apart from the bar so they can be
 * tested without a browser. The answer is kept in the browser
 * (`localStorage`, never a cookie) with the time it was given, and counts
 * for `ANSWER_DAYS`; then the bar asks again. Google Analytics loads only
 * after Allow, and never while the browser sends Do Not Track or Global
 * Privacy Control.
 */

/** Where the answer is kept in the browser. */
export const CONSENT_KEY = "bd-cookie-choice";

/** How long an answer counts: 6 months. */
export const ANSWER_DAYS = 183;

const DAY_MS = 24 * 60 * 60 * 1000;

export type Answer = "allow" | "no";

/** The footer link's `href`; the bar opens when it is followed. */
export const CHOICE_HREF = "#cookie-choice";

/** The answer given less than `ANSWER_DAYS` ago, else null (never asked, or too old). */
export function readAnswer(storage: () => Pick<Storage, "getItem">, now: number): Answer | null {
  let raw: string | null = null;
  try {
    raw = storage().getItem(CONSENT_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;
  try {
    const kept = JSON.parse(raw) as { answer?: unknown; at?: unknown };
    if (kept.answer !== "allow" && kept.answer !== "no") return null;
    if (typeof kept.at !== "number" || !Number.isFinite(kept.at)) return null;
    const age = now - kept.at;
    if (age < 0 || age >= ANSWER_DAYS * DAY_MS) return null;
    return kept.answer;
  } catch {
    return null;
  }
}

/** Keeps the answer with its time. A storage that refuses keeps it for this page only. */
export function writeAnswer(
  storage: () => Pick<Storage, "setItem">,
  answer: Answer,
  now: number,
): void {
  try {
    storage().setItem(CONSENT_KEY, JSON.stringify({ answer, at: now }));
  } catch {
    // Refused (a private window): the answer lasts for this page.
  }
}

/** True when the browser asks not to be tracked: Do Not Track or Global Privacy Control. */
export function asksNotToTrack(nav: {
  doNotTrack?: string | null;
  globalPrivacyControl?: boolean;
}): boolean {
  return nav.doNotTrack === "1" || nav.doNotTrack === "yes" || nav.globalPrivacyControl === true;
}

/** Google Analytics' script for a measurement ID. */
export function gaScriptUrl(id: string): string {
  return `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
}
