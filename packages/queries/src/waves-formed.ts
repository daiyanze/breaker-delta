/**
 * Waves formed: the `wave_formed` rows of `events` (ADR 0014), newest first,
 * for the Atom feed. A wave names its topic as it stands on the board now;
 * one whose topic was merged away names the topic it was merged into. The
 * Changes page's read model, which this was part of, was removed (ADR 0034).
 */
import type { FormedWave, WavesFormed } from "@bd/contracts";
import { events, wavePoints } from "@bd/db";
import { and, desc, eq, sql } from "drizzle-orm";
import type { QueryContext } from "./context.ts";
import { instant } from "./time.ts";
import { survivors, topicRef, wavesAt } from "./waves.ts";
import { say } from "./words.ts";

/** The most a caller gets when it names no limit. */
const DEFAULT_LIMIT = 100;

export async function wavesFormed(
  ctx: QueryContext,
  opts: { limit?: number } = {},
): Promise<WavesFormed> {
  const board = await ctx.board();
  if (board === null) return { waves: [] };
  const { languages, timeZone } = await ctx.settings();
  const rows = await ctx.db
    .select({
      id: events.id,
      topicId: events.topicId,
      at: events.at,
      sources: wavePoints.sourceCount,
    })
    .from(events)
    .leftJoin(
      wavePoints,
      and(eq(wavePoints.slot, events.slot), eq(wavePoints.topicId, events.topicId)),
    )
    .where(and(eq(events.type, "wave_formed"), sql`events.slot <= ${board}`))
    .orderBy(desc(events.at), desc(events.id))
    .limit(Math.max(0, opts.limit ?? DEFAULT_LIMIT));

  const survivor = await survivors(ctx);
  const home = (id: string) => survivor.get(id) ?? id;
  const waves = new Map(
    (await wavesAt(ctx, board, [...new Set(rows.map((r) => home(r.topicId)))])).map((w) => [
      w.id,
      topicRef(w),
    ]),
  );
  const out: FormedWave[] = [];
  for (const r of rows) {
    const topic = waves.get(home(r.topicId));
    if (topic === undefined) continue;
    out.push({
      id: String(r.id),
      at: instant(r.at, timeZone),
      topic,
      detail:
        r.sources === null
          ? say("change.wave_formed.plain", languages)
          : say("change.wave_formed", languages, { count: r.sources }),
    });
  }
  return { waves: out };
}
