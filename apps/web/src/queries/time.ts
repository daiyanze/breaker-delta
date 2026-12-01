/**
 * The site's calendar: a stored time (epoch ms) as the read contracts write
 * it, in the site's time zone (the `timeZone` setting). Standard `Intl` only.
 */

const HOUR_MS = 3_600_000;
const formats = new Map<string, Intl.DateTimeFormat>();

function format(timeZone: string): Intl.DateTimeFormat {
  let f = formats.get(timeZone);
  if (f === undefined) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formats.set(timeZone, f);
  }
  return f;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The zone's wall clock at `ms`, as the UTC time that shows the same digits. */
function wall(ms: number, timeZone: string): number {
  const parts: Record<string, number> = {};
  for (const p of format(timeZone).formatToParts(ms)) parts[p.type] = Number(p.value);
  const { year = 0, month = 1, day = 1, hour = 0, minute = 0, second = 0 } = parts;
  return Date.UTC(year, month - 1, day, hour, minute, second);
}

const wholeSecond = (ms: number) => Math.floor(ms / 1000) * 1000;

/** The zone's offset from UTC at `ms`, in ms. */
const offset = (ms: number, timeZone: string) => wall(ms, timeZone) - wholeSecond(ms);

/** The instant with the zone's offset, to the second: "2026-11-19T14:00:00+09:00". */
export function instant(ms: number, timeZone: string): string {
  const minutes = Math.round(offset(ms, timeZone) / 60_000);
  const abs = Math.abs(minutes);
  const local = new Date(wholeSecond(ms) + minutes * 60_000).toISOString().slice(0, 19);
  return `${local}${minutes < 0 ? "-" : "+"}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** The calendar day of `ms` in the zone: "2026-11-19". */
export const dayOf = (ms: number, timeZone: string): string =>
  new Date(wall(ms, timeZone)).toISOString().slice(0, 10);

/** The clock time of `ms` in the zone: "14:00". */
export const clockOf = (ms: number, timeZone: string): string =>
  new Date(wall(ms, timeZone)).toISOString().slice(11, 16);

/** The day `n` calendar days after `day` (before, when negative). */
export const addDays = (day: string, n: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 24 * HOUR_MS).toISOString().slice(0, 10);

/**
 * The first instant of `day` in the zone. Around a clock change midnight can
 * come twice (the first counts) or not at all (the day starts after the gap).
 */
export function dayStart(day: string, timeZone: string): number {
  const midnight = Date.parse(`${day}T00:00:00Z`);
  const candidates = [-26, -13, 0, 13, 26]
    .map((h) => midnight - offset(midnight + h * HOUR_MS, timeZone))
    .filter((ms) => dayOf(ms, timeZone) === day)
    .sort((a, b) => a - b);
  const first = candidates.find((ms) => dayOf(ms - 1, timeZone) < day);
  return first ?? candidates[0] ?? midnight;
}

/** The half-open range [from, to) of `day` in the zone, in epoch ms. */
export function dayRange(day: string, timeZone: string): { from: number; to: number } {
  return { from: dayStart(day, timeZone), to: dayStart(addDays(day, 1), timeZone) };
}
