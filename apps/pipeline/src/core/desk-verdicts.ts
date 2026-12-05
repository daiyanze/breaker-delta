/**
 * The desk's Verdicts tab (#80, ADR 0013): the verdicts the review step
 * proposed (#79) waiting for an editor, the confirmed ones, and a ruling on
 * one of them.
 *
 * A verdict row is never edited (invariant 5). Every ruling adds one row:
 *
 * - **Confirm** a proposed verdict: a `confirmed` row with the proposal's
 *   outcome, reason, language, evidence and writer, and the editor.
 * - **Overrule** a proposed verdict: a `confirmed` row with the editor's
 *   outcome and reason, no writer and no evidence ids.
 * - **Revise** the last confirmed verdict: a `confirmed` row with the
 *   editor's outcome and reason whose `revises` names it.
 *
 * Overruling and revising need a reason. The proposed row stays as it was;
 * the site shows only confirmed rows, so a confirmed first ruling has
 * `revises` null and only a revision reads as "revised".
 *
 * The new row, its `verdict` event (the change feed, ADR 0014) and its
 * `desk_audit` row are one batch, each written only while the verdict it
 * rules on has not been ruled on yet (no confirmed row for the test, or none
 * revising that verdict). SQLite and D1 run one statement at a time, so two
 * editors ruling at once add one row, not two, and the later one hears
 * `stale`. Ids are made from what is ruled on, so they are the same on every
 * attempt.
 */
import { LanguageSchema, OutcomeSchema } from "@bd/contracts";
import { slotId } from "@bd/core";
import { type Db, evidence, predictions, summaryTexts, topics, verdicts } from "@bd/db";
import type {
  DeskEditor,
  DeskVerdict,
  DeskVerdictResult,
  DeskVerdictRuling,
  DeskVerdictsView,
  DeskVerdictTest,
} from "@bd/ports";
import { and, asc, eq, sql } from "drizzle-orm";
import { sha256 } from "./commit.ts";
import { peekSettings } from "./settings.ts";

const confirmedOf = (test: DeskVerdictTest) =>
  test.verdicts.filter((v) => v.status === "confirmed");

export async function readDeskVerdicts(db: Db): Promise<DeskVerdictsView> {
  const rows = await db
    .select({
      id: verdicts.id,
      predictionId: verdicts.predictionId,
      outcome: verdicts.outcome,
      status: verdicts.status,
      lang: verdicts.lang,
      reason: verdicts.reason,
      revises: verdicts.revises,
      writer: verdicts.writer,
      editor: verdicts.editor,
      decidedAt: verdicts.decidedAt,
    })
    .from(verdicts)
    .orderBy(asc(verdicts.decidedAt), asc(verdicts.id))
    .all();
  const byTest = new Map<string, DeskVerdict[]>();
  for (const { predictionId, ...v } of rows) {
    byTest.set(predictionId, [...(byTest.get(predictionId) ?? []), v]);
  }
  if (byTest.size === 0) return { waiting: [], confirmed: [] };
  const ids = [...byTest.keys()];
  const among = sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );
  const tests = await db
    .select({
      id: predictions.id,
      slug: topics.slug,
      title: summaryTexts.title,
      lang: predictions.lang,
      criterion: predictions.criterion,
      dueAt: predictions.dueAt,
    })
    .from(predictions)
    .innerJoin(topics, eq(topics.id, predictions.topicId))
    .leftJoin(
      summaryTexts,
      and(
        eq(summaryTexts.summaryId, predictions.summaryId),
        eq(summaryTexts.lang, predictions.lang),
      ),
    )
    .where(sql`${predictions.id} IN (${among})`)
    .all();
  const found = await db
    .select({
      id: evidence.id,
      predictionId: evidence.predictionId,
      kind: evidence.kind,
      url: evidence.url,
      title: evidence.title,
      publisher: evidence.publisher,
    })
    .from(evidence)
    .where(sql`${evidence.predictionId} IN (${among})`)
    .orderBy(asc(evidence.id))
    .all();
  const all: DeskVerdictTest[] = tests.map((t) => ({
    predictionId: t.id,
    slug: t.slug,
    title: t.title,
    criterion: { lang: t.lang, text: t.criterion },
    dueAt: t.dueAt,
    verdicts: byTest.get(t.id) ?? [],
    evidence: found.filter((e) => e.predictionId === t.id).map(({ predictionId, ...e }) => e),
  }));
  const ruledAt = (t: DeskVerdictTest) => confirmedOf(t).at(-1)?.decidedAt ?? 0;
  return {
    waiting: all
      .filter((t) => confirmedOf(t).length === 0 && t.verdicts.length > 0)
      .sort((a, b) => a.dueAt - b.dueAt || a.predictionId.localeCompare(b.predictionId)),
    confirmed: all
      .filter((t) => confirmedOf(t).length > 0)
      .sort((a, b) => ruledAt(b) - ruledAt(a) || a.predictionId.localeCompare(b.predictionId)),
  };
}

export async function ruleDeskVerdict(
  db: Db,
  nowMs: number,
  editor: DeskEditor,
  ruling: DeskVerdictRuling,
): Promise<DeskVerdictResult> {
  if (typeof ruling?.verdictId !== "string") return { kind: "unknown" };
  const target = await db
    .select({
      id: verdicts.id,
      predictionId: verdicts.predictionId,
      outcome: verdicts.outcome,
      status: verdicts.status,
      lang: verdicts.lang,
      reason: verdicts.reason,
      evidenceIds: verdicts.evidenceIds,
      writer: verdicts.writer,
      topicId: predictions.topicId,
    })
    .from(verdicts)
    .innerJoin(predictions, eq(predictions.id, verdicts.predictionId))
    .where(eq(verdicts.id, ruling.verdictId))
    .get();
  if (!target) return { kind: "unknown" };

  let row: {
    outcome: string;
    lang: string;
    reason: string;
    evidenceIds: string;
    writer: string | null;
  };
  if (ruling.kind === "confirm") {
    if (target.status !== "proposed") return { kind: "stale" };
    row = target;
  } else if (ruling.kind === "rule") {
    const reason = typeof ruling.reason === "string" ? ruling.reason.trim() : "";
    if (reason === "") return { kind: "no-reason" };
    const outcome = OutcomeSchema.safeParse(ruling.outcome);
    const lang = LanguageSchema.safeParse(ruling.lang);
    if (!outcome.success || !lang.success) return { kind: "invalid" };
    row = { outcome: outcome.data, lang: lang.data, reason, evidenceIds: "[]", writer: null };
  } else {
    return { kind: "invalid" };
  }

  // A proposal is ruled on by the test's first confirmed row; a confirmed
  // verdict by the row that revises it.
  const first = target.status === "proposed";
  const id = `v${(await sha256(`${first ? target.predictionId : target.id}\n${first ? "confirmed" : "revised"}`)).slice(0, 24)}`;
  const revises = first ? null : target.id;
  const open = first
    ? sql`NOT EXISTS (SELECT 1 FROM verdicts WHERE prediction_id = ${target.predictionId} AND status = 'confirmed')`
    : sql`NOT EXISTS (SELECT 1 FROM verdicts WHERE revises = ${target.id} AND status = 'confirmed')`;
  const action =
    ruling.kind === "confirm" ? "verdict_confirm" : first ? "verdict_overrule" : "verdict_revise";
  const detail = JSON.stringify({
    verdictId: id,
    rules: target.id,
    predictionId: target.predictionId,
    outcome: row.outcome,
  });
  const { runIntervalMinutes } = await peekSettings(db);
  const slot = slotId(nowMs, runIntervalMinutes);
  // Audit and event first: they read the same "not ruled yet" as the verdict
  // row, which the insert itself would end.
  await db.batch([
    db.run(sql`INSERT INTO desk_audit (editor, method, action, detail, at)
      SELECT ${editor.id}, ${editor.method}, ${action}, ${detail}, ${nowMs} WHERE ${open}`),
    db.run(sql`INSERT INTO events (type, topic_id, slot, at, verdict_id)
      SELECT 'verdict', ${target.topicId}, ${slot}, ${nowMs}, ${id} WHERE ${open}`),
    db.run(sql`INSERT INTO verdicts (id, prediction_id, outcome, status, lang, reason,
        evidence_ids, revises, writer, editor, decided_at)
      SELECT ${id}, ${target.predictionId}, ${row.outcome}, 'confirmed', ${row.lang},
        ${row.reason}, ${row.evidenceIds}, ${revises}, ${row.writer}, ${editor.id}, ${nowMs}
      WHERE ${open}`),
  ]);
  const stored = await db
    .select({ editor: verdicts.editor, decidedAt: verdicts.decidedAt })
    .from(verdicts)
    .where(eq(verdicts.id, id))
    .get();
  if (!stored || stored.editor !== editor.id || stored.decidedAt !== nowMs)
    return { kind: "stale" };
  return { kind: "ok", verdictId: id };
}
