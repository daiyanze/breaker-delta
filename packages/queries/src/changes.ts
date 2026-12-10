/**
 * The change feed: the `events` rows (ADR 0014) by run, newest first. A
 * change names its topic as it stands on the board now; one whose topic was
 * merged away names the topic it was merged into.
 */
import type { Change, Changes, ChangeType } from "@bd/contracts";
import { slotStart } from "@bd/core";
import { corrections, events, summaries, verdicts, wavePoints } from "@bd/db";
import { and, desc, eq, type SQL, sql } from "drizzle-orm";
import { among, type QueryContext } from "./context.ts";
import { correctionNotes } from "./summaries.ts";
import { clockOf, instant } from "./time.ts";
import { latestVersion, survivors, topicRef, wavesAt, withdrawn, withheld } from "./waves.ts";
import { say } from "./words.ts";

/** The desk's types; the others are a run's and wait for the board. */
const DESK = sql.raw("('corrected', 'withdrawn', 'verdict')");

/** `{ from, to }` of a rising event's detail, when it holds both numbers. */
function rise(detail: string | null): { from: number; to: number } | null {
  try {
    const { from, to } = JSON.parse(detail ?? "null") ?? {};
    if (typeof from !== "number" || typeof to !== "number") return null;
    return { from: Math.round(from), to: Math.round(to) };
  } catch {
    return null;
  }
}

/**
 * Whole runs, newest first, up to `feedLimit` changes a page (the `feedLimit`
 * setting, #61) and at least one run.
 */
export async function changes(
  ctx: QueryContext,
  opts: { before?: string; types?: readonly ChangeType[] } = {},
): Promise<Changes> {
  const board = await ctx.board();
  if (board === null) return { runs: [], nextBefore: null };
  const { feedLimit, languages, timeZone } = await ctx.settings();

  const conditions: SQL[] = [
    sql`(events.type IN ${DESK} OR events.slot <= ${board})`,
    // A verdict the model only proposed is not a change (ADR 0013).
    sql`(events.type <> 'verdict' OR EXISTS (SELECT 1 FROM ${verdicts} v
      WHERE v.id = events.verdict_id AND v.status = 'confirmed'))`,
  ];
  if (opts.before !== undefined) conditions.push(sql`events.slot < ${opts.before}`);
  if (opts.types !== undefined) conditions.push(sql`events.type IN ${among(opts.types)}`);
  const perRun = await ctx.db
    .select({ slot: events.slot, count: sql<number>`count(*)` })
    .from(events)
    .where(and(...conditions))
    .groupBy(events.slot)
    .orderBy(desc(events.slot))
    .limit(feedLimit + 1);
  const page: string[] = [];
  let total = 0;
  for (const run of perRun) {
    total += Number(run.count);
    if (page.length > 0 && total > feedLimit) break;
    page.push(run.slot);
  }

  const rows = await ctx.db
    .select({
      id: events.id,
      type: events.type,
      topicId: events.topicId,
      slot: events.slot,
      at: events.at,
      correctionId: events.correctionId,
      detail: events.detail,
      outcome: verdicts.outcome,
      version: summaries.version,
      sources: wavePoints.sourceCount,
      // The correction's own summary, whatever the event points at: a
      // withdrawn version, or a latest one that is withheld.
      withheld: sql<number>`EXISTS (SELECT 1 FROM ${corrections} f
        JOIN ${summaries} ON summaries.id = f.summary_id
        WHERE f.id = events.correction_id AND (${withdrawn}
          OR (${latestVersion(board)} AND ${withheld(board)})))`,
    })
    .from(events)
    .leftJoin(verdicts, eq(verdicts.id, events.verdictId))
    .leftJoin(summaries, eq(summaries.id, events.summaryId))
    .leftJoin(
      wavePoints,
      and(eq(wavePoints.slot, events.slot), eq(wavePoints.topicId, events.topicId)),
    )
    .where(and(...conditions, sql`events.slot IN ${among(page)}`))
    .orderBy(desc(events.slot), desc(events.at), desc(events.id));

  const survivor = await survivors(ctx);
  const home = (id: string) => survivor.get(id) ?? id;
  const waves = new Map(
    (await wavesAt(ctx, board, [...new Set(rows.map((r) => home(r.topicId)))])).map((w) => [
      w.id,
      topicRef(w),
    ]),
  );
  const notes = await correctionNotes(
    ctx,
    rows.flatMap((r) => r.correctionId ?? []),
  );
  const detail = (r: (typeof rows)[number]): Change["detail"] => {
    switch (r.type) {
      case "wave_formed":
        return r.sources === null
          ? say("change.wave_formed.plain", languages)
          : say("change.wave_formed", languages, { count: r.sources });
      case "wave_rising": {
        const numbers = rise(r.detail);
        return numbers === null
          ? say("change.wave_rising.plain", languages)
          : say("change.wave_rising", languages, numbers);
      }
      case "summary_updated":
        return r.version === null
          ? say("change.summary_updated.plain", languages)
          : say("change.summary_updated", languages, { version: r.version });
      case "went_flat":
        return say("change.went_flat", languages);
      case "corrected":
        // A correction may quote the version it corrects: once that version
        // is withheld, only code's line is left.
        return r.correctionId === null || r.withheld
          ? say("change.corrected", languages)
          : notes(r.correctionId, "change.corrected");
      case "withdrawn":
        return r.correctionId === null
          ? say("change.withdrawn", languages)
          : notes(r.correctionId, "change.withdrawn");
      case "verdict":
        return say(`change.verdict.${r.outcome ?? "undetermined"}`, languages);
    }
  };
  const bySlot = new Map<string, Change[]>();
  for (const r of rows) {
    const topic = waves.get(home(r.topicId));
    if (topic === undefined) continue;
    const change: Change = {
      id: String(r.id),
      type: r.type,
      at: instant(r.at, timeZone),
      topic,
      detail: detail(r),
    };
    bySlot.set(r.slot, [...(bySlot.get(r.slot) ?? []), change]);
  }
  return {
    runs: [...bySlot].map(([slot, list]) => ({
      slot,
      startsAt: instant(slotStart(slot), timeZone),
      label: clockOf(slotStart(slot), timeZone),
      changes: list,
    })),
    nextBefore: page.length < perRun.length ? (page.at(-1) ?? null) : null,
  };
}
