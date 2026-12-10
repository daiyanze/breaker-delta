/** @jsxImportSource preact */
/**
 * The track record's rows (#131, boards 06 to 08): the ledger, the overdue
 * tests and the scores by summary writer, under the overview (`record.tsx`).
 *
 * Nothing is decided here. Where a test stands is the read contract's mark
 * for it, which rows are overdue is its `overdue` list, and a writer's rate
 * is its `byWriter`. A test and a verdict's reason are shown as stored, in
 * the language they were written in. An overdue row is listed under Overdue
 * only, so each wave has one row on the page.
 */
import type { Language, SiteMeta, TrackRecord } from "@bd/contracts";
import { Ledger, type LedgerRowProps, WriterScores, type WriterScoresProps } from "@bd/ui/patterns";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { Translate } from "../strings/index.ts";
import { stampDate, stubName } from "./verdicts.tsx";

type Row = TrackRecord["ledger"][number];
type Mark = TrackRecord["marks"][number]["mark"];

/** A text in the page's language, else the first one there is. */
export function textIn<T extends { lang: Language; text: string }>(
  texts: readonly T[],
  lang: Language,
) {
  return texts.find((t) => t.lang === lang) ?? texts[0];
}

/**
 * One row. `mark` is the read contract's mark for the row's test; the
 * contract has one for every registered test, and a row without one is
 * shown by its last confirmed verdict, else as due.
 */
export function ledgerRow(
  row: Row,
  mark: Mark | undefined,
  lang: Language,
  meta: SiteMeta,
  t: Translate,
): LedgerRowProps {
  const date = (at: string) => stampDate(at, lang, meta.timeZone);
  const { id, criterion, dueAt, verdicts } = row.prediction;
  const confirmed = verdicts.filter((v) => v.status === "confirmed");
  const current = confirmed.at(-1);
  const stands = mark ?? current?.outcome ?? "waiting";
  const since = t("ledger.since", { date: date(row.formedAt) });
  const due = t("stamp.due", { date: date(dueAt) });
  const shared = {
    id,
    criterion,
    topic: { ...stubName(row, lang), href: pathIn(`/topic/${row.slug}`, lang, meta) },
  };
  if (stands === "waiting") {
    return {
      ...shared,
      stamp: { kind: "due", label: due },
      dates: [since, t("ledger.waiting")],
    };
  }
  if (stands === "under_review") {
    const proposed = verdicts.filter((v) => v.status === "proposed").at(-1);
    return {
      ...shared,
      stamp: { kind: "under_review", label: t("stamp.under_review") },
      evidence: {
        text:
          proposed === undefined
            ? t("ledger.noProposal")
            : t("ledger.proposed", { outcome: t(`mark.${proposed.outcome}`) }),
        lang,
      },
      dates: [since, due],
    };
  }
  const evidence = current === undefined ? undefined : textIn(current.reason, lang);
  const revised = current !== undefined && current.revises !== null;
  return {
    ...shared,
    stamp: {
      kind: stands,
      label: revised ? t("stamp.revised", { outcome: t(`stamp.${stands}`) }) : t(`stamp.${stands}`),
    },
    ...(evidence === undefined ? {} : { evidence }),
    earlier: confirmed.slice(0, -1).flatMap((v) => {
      const reason = textIn(v.reason, lang);
      if (reason === undefined) return [];
      const outcome = t("ledger.earlier.outcome", { outcome: t(`stamp.${v.outcome}`) });
      return [{ id: v.id, label: t("ledger.earlier"), outcome, reason }];
    }),
    dates: [
      since,
      due,
      ...(current === undefined
        ? []
        : [t(revised ? "stub.revised" : "stub.confirmed", { date: date(current.decidedAt) })]),
    ],
  };
}

/** A writer's line and bar. No rate, no bar and no percentage. */
export function writerScore(
  writer: TrackRecord["byWriter"][number],
  t: Translate,
): WriterScoresProps["writers"][number] {
  const { summaries: count, rate } = writer;
  const percent = rate === null ? undefined : Math.round(rate * 100);
  const held =
    percent === undefined
      ? t("writers.noRate")
      : t("writers.held", { rate: t("record.rate", { percent }) });
  return {
    name: writer.writer,
    detail: t(count === 1 ? "writers.detail.one" : "writers.detail.other", { count, held }),
    ...(percent === undefined ? {} : { percent }),
  };
}

/** The three sections under the overview. */
export function ledgerSections(
  record: Pick<TrackRecord, "ledger" | "overdue" | "marks" | "byWriter" | "registered">,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
): VNode {
  const marks = new Map(record.marks.map((m) => [m.predictionId, m.mark]));
  const rowProps = (row: Row) => ledgerRow(row, marks.get(row.prediction.id), lang, meta, t);
  const overdue = new Set(record.overdue.map((row) => row.prediction.id));
  const rows = record.ledger.filter((row) => !overdue.has(row.prediction.id));
  // Board 06's sentence while every test is waiting for its due date, then board 07's.
  const nothingDue = record.marks.every((m) => m.mark === "waiting");
  // Board 06: until one writer has a rate, a sentence stands in for the list.
  const scored = record.byWriter.some((w) => w.rate !== null);
  return (
    <>
      <Ledger
        id="ledger"
        name={t("ledger.name")}
        note={t("ledger.note")}
        rows={rows.map(rowProps)}
        empty={t(record.registered === 0 ? "verdicts.noneRegistered" : "ledger.none")}
        more={{
          showAll: t("index.showAll", { count: rows.length }),
          showFewer: t("ledger.showFewer"),
        }}
      />
      <Ledger
        id="overdue"
        name={t("overdue.name")}
        rows={record.overdue.map(rowProps)}
        empty={t(nothingDue ? "overdue.notYet" : "overdue.none")}
      />
      <WriterScores
        id="writers"
        name={t("writers.name")}
        note={t("writers.note")}
        writers={scored ? record.byWriter.map((w) => writerScore(w, t)) : []}
        empty={t("writers.none")}
      />
    </>
  );
}
