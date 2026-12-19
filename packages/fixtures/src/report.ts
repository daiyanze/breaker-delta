/**
 * A set's report (the read contracts' `report`): each wave's tallest row
 * in the set's editions of the period. A set holds a few editions of one
 * day, so its daily, weekly and monthly reports read the same rows, and it
 * has no period before or after.
 */
import {
  type Edition,
  type RankRow,
  REPORT_WAVES_MAX,
  type Report,
  type ReportKind,
} from "@bd/contracts";

const DAY_MS = 86_400_000;
const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

function periodOf(kind: ReportKind, day: string): string {
  if (kind === "daily") return day;
  if (kind === "monthly") return day.slice(0, 7);
  return addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
}

function periodDays(kind: ReportKind, period: string): { first: string; next: string } | null {
  if (kind === "monthly") {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return null;
    const first = `${period}-01`;
    return { first, next: `${addDays(first, 32).slice(0, 7)}-01` };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(period) || Number.isNaN(Date.parse(period))) return null;
  if (periodOf(kind, period) !== period) return null;
  return { first: period, next: addDays(period, kind === "daily" ? 1 : 7) };
}

/** An instant's own calendar day and offset: fixture instants are written in the site's zone. */
const dayOfInstant = (at: string) => at.slice(0, 10);
const offsetOf = (at: string) => at.slice(19);

export function fixtureReport(
  editions: readonly Edition[],
  latest: Edition | null,
  opts: { kind: ReportKind; period?: string; limit?: number },
): Report | null {
  if (latest === null) return null;
  const { kind } = opts;
  const period = opts.period ?? periodOf(kind, dayOfInstant(latest.startsAt));
  const days = periodDays(kind, period);
  if (days === null) return null;
  const inPeriod = (at: string) => dayOfInstant(at) >= days.first && dayOfInstant(at) < days.next;
  const peaks = new Map<string, { row: RankRow; at: string }>();
  const within = editions
    .filter((e) => inPeriod(e.startsAt) && e.startsAt <= latest.startsAt)
    .sort((a, b) => (a.startsAt < b.startsAt ? -1 : 1));
  for (const edition of within) {
    for (const row of edition.ranking) {
      const was = peaks.get(row.slug);
      if (was === undefined || row.height > was.row.height) {
        peaks.set(row.slug, { row, at: edition.startsAt });
      }
    }
  }
  if (peaks.size === 0) return null;
  const listed = [...peaks.values()].sort(
    (a, b) =>
      b.row.height - a.row.height ||
      (a.at < b.at ? -1 : a.at > b.at ? 1 : 0) ||
      (a.row.slug < b.row.slug ? -1 : 1),
  );
  const offset = offsetOf(latest.startsAt);
  const limit = Math.max(0, Math.min(REPORT_WAVES_MAX, Math.floor(opts.limit ?? 10)));
  return {
    kind,
    period,
    from: `${days.first}T00:00:00${offset}`,
    to: `${days.next}T00:00:00${offset}`,
    complete: dayOfInstant(latest.startsAt) >= days.next,
    waveCount: listed.length,
    formedCount: listed.filter(({ row }) => inPeriod(row.formedAt)).length,
    waves: listed.slice(0, limit).map(({ row, at }) => ({
      slug: row.slug,
      headlines: row.headlines,
      shortTitles: row.shortTitles,
      sourceHeadline: row.sourceHeadline,
      peak: row.height,
      peakAt: at,
      formed: inPeriod(row.formedAt),
      category: row.category,
    })),
    earlier: null,
    later: null,
  };
}
