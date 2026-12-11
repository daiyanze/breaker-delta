/**
 * The tests and their verdicts: an edition's stubs, a topic's prediction and
 * the track record. A prediction is never edited and a verdict is only
 * added (invariant 5, ADR 0013), so where a test stands is its last
 * confirmed verdict; the earlier ones stay in the list.
 */
import type {
  Edition,
  Language,
  LocalizedText,
  Prediction,
  TrackRecord,
  Verdict,
} from "@bd/contracts";
import { slotStart } from "@bd/core";
import { predictions, summaries, topics, verdicts } from "@bd/db";
import { and, asc, eq, lte, ne, sql } from "drizzle-orm";
import { among, DAY_MS, type QueryContext } from "./context.ts";
import { instant } from "./time.ts";
import { type Names, namesOf } from "./waves.ts";

/** The writer of the pre-1.0 import's summaries (`LEGACY_SOURCE` in the pipeline, ADR 0029). */
const LEGACY_WRITER = "pre-1.0";

interface VerdictRow {
  id: string;
  outcome: Verdict["outcome"];
  status: Verdict["status"];
  reason: LocalizedText;
  revises: string | null;
  decidedAt: number;
}

export interface Test {
  id: string;
  topicId: string;
  slug: string;
  formedAt: number;
  /** The provider that wrote the summary the test came with. */
  writer: string | null;
  criterion: LocalizedText;
  hash: string;
  registeredAt: number;
  dueAt: number;
  /** Oldest first. */
  verdicts: VerdictRow[];
}

/**
 * The tests registered by `slot`, oldest first, with the verdicts decided by
 * `until`; only those of `topicIds` when given.
 */
export async function testsAt(
  ctx: QueryContext,
  slot: string,
  opts: { until?: number; topicIds?: readonly string[] } = {},
): Promise<Test[]> {
  const rows = await ctx.db
    .select({
      id: predictions.id,
      topicId: predictions.topicId,
      slug: topics.slug,
      formedAt: topics.formedAt,
      writer: summaries.writer,
      lang: predictions.lang,
      criterion: predictions.criterion,
      hash: predictions.hash,
      registeredAt: predictions.registeredAt,
      dueAt: predictions.dueAt,
    })
    .from(predictions)
    .innerJoin(topics, eq(topics.id, predictions.topicId))
    .leftJoin(summaries, eq(summaries.id, predictions.summaryId))
    .where(
      and(
        lte(predictions.registeredAt, slotStart(slot)),
        ...(opts.topicIds === undefined
          ? []
          : [sql`${predictions.topicId} IN ${among(opts.topicIds)}`]),
      ),
    )
    .orderBy(asc(predictions.registeredAt), asc(predictions.id));
  const decided = await ctx.db
    .select({
      id: verdicts.id,
      predictionId: verdicts.predictionId,
      outcome: verdicts.outcome,
      status: verdicts.status,
      lang: verdicts.lang,
      reason: verdicts.reason,
      revises: verdicts.revises,
      decidedAt: verdicts.decidedAt,
    })
    .from(verdicts)
    .where(
      and(
        sql`${verdicts.predictionId} IN ${among(rows.map((r) => r.id))}`,
        lte(verdicts.decidedAt, opts.until ?? ctx.now),
      ),
    )
    .orderBy(asc(verdicts.decidedAt), asc(verdicts.id));
  const byTest = new Map<string, VerdictRow[]>();
  for (const { predictionId, lang, reason, ...v } of decided) {
    const row = { ...v, reason: { lang: lang as Language, text: reason } };
    byTest.set(predictionId, [...(byTest.get(predictionId) ?? []), row]);
  }
  return rows.map((r) => ({
    id: r.id,
    topicId: r.topicId,
    slug: r.slug,
    formedAt: r.formedAt ?? r.registeredAt,
    writer: r.writer,
    criterion: { lang: r.lang as Language, text: r.criterion },
    hash: r.hash,
    registeredAt: r.registeredAt,
    dueAt: r.dueAt,
    verdicts: byTest.get(r.id) ?? [],
  }));
}

const confirmed = (test: Test) => test.verdicts.filter((v) => v.status === "confirmed");
const current = (test: Test) => confirmed(test).at(-1);
const revised = (test: Test) => confirmed(test).some((v) => v.revises !== null);

export function predictionOf(test: Test, timeZone: string): Prediction {
  return {
    id: test.id,
    criterion: test.criterion,
    hash: test.hash,
    registeredAt: instant(test.registeredAt, timeZone),
    dueAt: instant(test.dueAt, timeZone),
    verdicts: test.verdicts.map((v) => ({
      id: v.id,
      outcome: v.outcome,
      status: v.status,
      decidedAt: instant(v.decidedAt, timeZone),
      reason: [v.reason],
      revises: v.revises,
    })),
  };
}

/**
 * An edition's stubs: tests with no confirmed verdict due by `stubDays`
 * after the edition (past due ones too: they are under review), soonest
 * first; and verdicts confirmed in the `stubDays` before `until`, newest
 * first. `until` is when the edition stopped being the latest.
 */
export async function stubs(
  ctx: QueryContext,
  slot: string,
  until: number,
): Promise<Edition["verdicts"]> {
  const { timeZone, stubDays } = await ctx.settings();
  const span = stubDays * DAY_MS;
  const tests = await testsAt(ctx, slot, { until });
  const names = await namesOf(
    ctx,
    slot,
    tests.map((t) => t.topicId),
  );
  const due: (Edition["verdicts"]["due"][number] & { at: number })[] = [];
  const recent: (Edition["verdicts"]["recent"][number] & { at: number })[] = [];
  for (const test of tests) {
    const name = names.get(test.topicId);
    if (name === undefined) continue;
    const shared = { predictionId: test.id, slug: test.slug, ...name, criterion: test.criterion };
    const verdict = current(test);
    if (verdict === undefined) {
      if (test.dueAt > slotStart(slot) + span) continue;
      due.push({
        ...shared,
        registeredAt: instant(test.registeredAt, timeZone),
        dueAt: instant(test.dueAt, timeZone),
        at: test.dueAt,
      });
    } else if (verdict.decidedAt > until - span) {
      recent.push({
        ...shared,
        outcome: verdict.outcome,
        confirmedAt: instant(verdict.decidedAt, timeZone),
        revised: revised(test),
        at: verdict.decidedAt,
      });
    }
  }
  return {
    due: due.sort((a, b) => a.at - b.at).map(({ at, ...stub }) => stub),
    recent: recent.sort((a, b) => b.at - a.at).map(({ at, ...stub }) => stub),
  };
}

/** The contract's rate: hits plus half the partials over the decided ones; null with none. */
function rateOf(tests: readonly Test[]): number | null {
  const outcomes = tests.flatMap((t) => current(t)?.outcome ?? []);
  const count = (o: Verdict["outcome"]) => outcomes.filter((x) => x === o).length;
  const decided = outcomes.length - count("undetermined");
  return decided === 0 ? null : (count("hit") + count("partial") / 2) / decided;
}

export async function trackRecord(ctx: QueryContext): Promise<TrackRecord> {
  const slot = await ctx.board();
  const { timeZone, overdueGraceDays } = await ctx.settings();
  const tests = slot === null ? [] : await testsAt(ctx, slot);
  const names =
    slot === null
      ? new Map<string, Names>()
      : await namesOf(
          ctx,
          slot,
          tests.map((t) => t.topicId),
        );
  const row = (test: Test): TrackRecord["ledger"] => {
    const name = names.get(test.topicId);
    if (name === undefined) return [];
    return [
      {
        slug: test.slug,
        ...name,
        prediction: predictionOf(test, timeZone),
        formedAt: instant(test.formedAt, timeZone),
      },
    ];
  };
  const mark = (test: Test): TrackRecord["marks"][number]["mark"] => {
    const verdict = current(test);
    if (verdict !== undefined) return verdict.outcome;
    return test.verdicts.length > 0 || test.dueAt <= ctx.now ? "under_review" : "waiting";
  };
  const count = (o: Verdict["outcome"]) => tests.filter((t) => current(t)?.outcome === o).length;
  const decided = tests.filter((t) => current(t) !== undefined);
  const graceMs = overdueGraceDays * DAY_MS;

  const written =
    slot === null
      ? []
      : await ctx.db
          .select({ writer: summaries.writer, summaries: sql<number>`count(*)` })
          .from(summaries)
          // The pre-1.0 import's summaries are not the record's (ADR 0029, decision 2).
          .where(
            and(
              eq(summaries.status, "published"),
              lte(summaries.slot, slot),
              ne(summaries.writer, LEGACY_WRITER),
            ),
          )
          .groupBy(summaries.writer)
          .orderBy(sql`count(*) DESC`, asc(summaries.writer));
  const firstDue = Math.min(...tests.map((t) => t.dueAt));
  return {
    score: {
      rate: rateOf(tests),
      confirmed: decided.length,
      hit: count("hit"),
      partial: count("partial"),
      miss: count("miss"),
      undetermined: count("undetermined"),
    },
    registered: tests.length,
    marks: tests.map((t) => ({
      predictionId: t.id,
      slug: t.slug,
      mark: mark(t),
      revised: revised(t),
    })),
    ledger: tests.flatMap(row),
    overdue: tests
      .filter((t) => current(t) === undefined && t.dueAt + graceMs < ctx.now)
      .flatMap(row),
    byWriter: written.map((w) => ({
      writer: w.writer,
      summaries: Number(w.summaries),
      rate: rateOf(tests.filter((t) => t.writer === w.writer)),
    })),
    firstDueAt: decided.length === 0 && tests.length > 0 ? instant(firstDue, timeZone) : null,
  };
}
