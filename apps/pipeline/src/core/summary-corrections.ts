/**
 * Withdrawing and correcting a summary at the desk (#78, ADR 0006).
 *
 * A published summary is never edited (invariant 4). Either action adds a
 * `corrections` row (`withdrawal` or `correction`) naming the version, its
 * notes to readers in `correction_texts`, its change event (`withdrawn` or
 * `corrected`, ADR 0014) and its `desk_audit` row (`summary_withdraw`,
 * `summary_correct`), in one batch. Any published version can be withdrawn
 * or corrected, the latest or an earlier one. The prediction its topic
 * registered is not touched: it stays when its summary is withdrawn
 * (ADR 0006, invariant 5).
 *
 * The site already reads these rows: a withdrawn latest version shows as
 * withdrawn with no text, a correction's note shows under its version
 * (`packages/queries/src/summaries.ts`). So that a reader stops seeing the
 * text at once, the action then purges the site's cached pages for the topic
 * through the `SiteCache` port, as the publish steps do. A purge that fails
 * leaves the change saved; the site then serves a page cached before it for
 * `siteCacheSeconds` (at most 60) locally, and on Cloudflare for
 * `siteSharedCacheSeconds` (the shared cache, ADR 0027) and no longer.
 *
 * Every row is written only while the version is not withdrawn, read in the
 * same statement: SQLite and D1 run one statement at a time, so two editors
 * withdrawing at once add one withdrawal, and the later one hears
 * `withdrawn`. Each call makes a fresh random id, so it can tell its own
 * row from another's: the same editor acting twice in one millisecond
 * writes two corrections, or hears `withdrawn` for a second withdrawal,
 * never `ok` for a row it did not write (#78 review).
 */
import { LanguageSchema } from "@bd/contracts";
import { slotId } from "@bd/core";
import { corrections, type Db, summaries } from "@bd/db";
import type { DeskEditor, SiteCache, SummaryFix, SummaryFixResult } from "@bd/ports";
import { and, eq, sql } from "drizzle-orm";
import { peekSettings } from "./settings.ts";
import { withTraditional } from "./traditional.ts";

type Kind = "withdrawal" | "correction";

const ACTIONS = {
  withdrawal: { audit: "summary_withdraw", event: "withdrawn" },
  correction: { audit: "summary_correct", event: "corrected" },
} as const;

/** The notes, checked; null when one is malformed or a language repeats. */
function notesOf(texts: unknown): { lang: string; text: string }[] | null {
  if (texts === undefined) return [];
  if (!Array.isArray(texts)) return null;
  const out: { lang: string; text: string }[] = [];
  for (const t of texts) {
    const lang = LanguageSchema.safeParse((t as { lang?: unknown } | null)?.lang);
    const raw = (t as { text?: unknown } | null)?.text;
    const text = typeof raw === "string" ? raw.trim() : "";
    if (!lang.success || text === "") return null;
    if (out.some((o) => o.lang === lang.data)) return null;
    out.push({ lang: lang.data, text });
  }
  return out;
}

async function fixSummary(
  db: Db,
  site: SiteCache,
  nowMs: number,
  editor: DeskEditor,
  kind: Kind,
  fix: SummaryFix,
): Promise<SummaryFixResult> {
  if (typeof fix?.summaryId !== "string") return { kind: "unknown" };
  if (fix.topicId !== undefined && typeof fix.topicId !== "string") return { kind: "invalid" };
  const notes = notesOf(fix.texts);
  if (notes === null || (kind === "correction" && notes.length === 0)) {
    return { kind: "invalid" };
  }
  const target = await db
    .select({ id: summaries.id, topicId: summaries.topicId })
    .from(summaries)
    .where(and(eq(summaries.id, fix.summaryId), eq(summaries.status, "published")))
    .get();
  if (!target || (fix.topicId !== undefined && fix.topicId !== target.topicId)) {
    return { kind: "unknown" };
  }

  const id = `${kind === "withdrawal" ? "w" : "c"}${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`;
  const open = sql`NOT EXISTS (SELECT 1 FROM corrections
    WHERE summary_id = ${target.id} AND kind = 'withdrawal')`;
  const { audit, event } = ACTIONS[kind];
  const detail = JSON.stringify({
    correctionId: id,
    summaryId: target.id,
    topicId: target.topicId,
    langs: notes.map((n) => n.lang),
  });
  const { runIntervalMinutes } = await peekSettings(db);
  const slot = slotId(nowMs, runIntervalMinutes);
  // The correction row last: every other row reads the same "not withdrawn
  // yet", which a withdrawal row would end.
  await db.batch([
    db.run(sql`INSERT INTO desk_audit (editor, method, action, detail, at)
      SELECT ${editor.id}, ${editor.method}, ${audit}, ${detail}, ${nowMs} WHERE ${open}`),
    db.run(sql`INSERT INTO events (type, topic_id, slot, at, summary_id, correction_id)
      SELECT ${event}, ${target.topicId}, ${slot}, ${nowMs}, ${target.id}, ${id} WHERE ${open}`),
    // The Traditional note with the Simplified one (ADR 0032), unless the editor wrote it.
    ...withTraditional(notes).map((n) =>
      db.run(sql`INSERT INTO correction_texts (correction_id, lang, text)
        SELECT ${id}, ${n.lang}, ${n.text} WHERE ${open}`),
    ),
    db.run(sql`INSERT INTO corrections (id, summary_id, kind, editor, at)
      SELECT ${id}, ${target.id}, ${kind}, ${editor.id}, ${nowMs} WHERE ${open}`),
  ]);
  const stored = await db
    .select({ id: corrections.id })
    .from(corrections)
    .where(eq(corrections.id, id))
    .get();
  if (!stored) return { kind: "withdrawn" };

  let purged = true;
  try {
    await site.purge({ slot, topicIds: [target.topicId] });
  } catch {
    purged = false;
  }
  return { kind: "ok", correctionId: id, purged };
}

export function createSummaryCorrections(
  db: Db,
  clock: { now(): number },
  site: SiteCache,
): {
  withdrawSummary(editor: DeskEditor, fix: SummaryFix): Promise<SummaryFixResult>;
  correctSummary(editor: DeskEditor, fix: SummaryFix): Promise<SummaryFixResult>;
} {
  return {
    withdrawSummary: (editor, fix) => fixSummary(db, site, clock.now(), editor, "withdrawal", fix),
    correctSummary: (editor, fix) => fixSummary(db, site, clock.now(), editor, "correction", fix),
  };
}
