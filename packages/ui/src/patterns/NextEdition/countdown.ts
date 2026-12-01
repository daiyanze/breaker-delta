/** How long until the next run, in words (#116). The interval is a setting: minutes or a day. */
export interface CountdownTexts {
  /** "in {minutes} min". */
  inMinutes: string;
  /** "in {hours} h". */
  inHours: string;
  /** "in {hours} h {minutes} min". */
  inHoursMinutes: string;
  /** Once the time has come, "due now". */
  due: string;
}

const MINUTE = 60_000;

/** Whole minutes left, a started one counted; 0 once the time has come. */
function minutesLeft(at: number, now: number): number {
  return Math.max(0, Math.ceil((at - now) / MINUTE));
}

export function countdown(at: number, now: number, t: CountdownTexts): string {
  const left = minutesLeft(at, now);
  if (left === 0) return t.due;
  const hours = Math.floor(left / 60);
  const minutes = left % 60;
  const text = hours === 0 ? t.inMinutes : minutes === 0 ? t.inHours : t.inHoursMinutes;
  return text.replace("{hours}", String(hours)).replace("{minutes}", String(minutes));
}

/** Milliseconds until the words change; null when they no longer do. */
export function untilChange(at: number, now: number): number | null {
  const left = minutesLeft(at, now);
  return left === 0 ? null : at - (left - 1) * MINUTE - now;
}
