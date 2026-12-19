/**
 * A report's period (owner, 2026-12-20) as calendar days: a day, the week
 * from a Monday, or a month. Plain calendar arithmetic on day strings; the
 * time zone comes in where a day becomes instants (`time.ts`).
 */
import type { ReportKind } from "@bd/contracts";
import { addDays } from "./time.ts";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Whether `day` is a real calendar day. */
const real = (day: string) =>
  DAY.test(day) && new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;

/** The period of `kind` that holds `day`. */
export function periodOf(kind: ReportKind, day: string): string {
  if (kind === "daily") return day;
  if (kind === "monthly") return day.slice(0, 7);
  // Monday is the week's first day (ISO 8601): getUTCDay counts from Sunday.
  const weekday = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(day, -weekday);
}

/** The period's first day and the first day after it; null when `period` is not one of `kind`. */
export function periodDays(
  kind: ReportKind,
  period: string,
): { first: string; next: string } | null {
  if (kind === "monthly") {
    if (!MONTH.test(period)) return null;
    const first = `${period}-01`;
    // The 1st of the next month: 32 days on is always in it.
    return { first, next: `${addDays(first, 32).slice(0, 7)}-01` };
  }
  if (!real(period) || periodOf(kind, period) !== period) return null;
  return { first: period, next: addDays(period, kind === "daily" ? 1 : 7) };
}
