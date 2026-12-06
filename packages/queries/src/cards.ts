/** Share cards' data (ADR 0009): read from the other queries, so a card and its page agree. */
import type { Edition, Language, ShareCardData, ShareCardKey } from "@bd/contracts";
import { slotStart } from "@bd/core";
import { topics } from "@bd/db";
import { and, eq, isNull } from "drizzle-orm";
import type { QueryContext } from "./context.ts";
import { edition } from "./editions.ts";
import { trackRecord } from "./record.ts";
import { clockOf, dayOf } from "./time.ts";
import { type Names, wavesAt } from "./waves.ts";

const headline = (name: Names, lang: Language) =>
  name.headlines.find((h) => h.lang === lang) ?? name.sourceHeadline;

/** Null for a topic that has no page, and for a language the site does not have. */
export async function shareCard(
  ctx: QueryContext,
  key: ShareCardKey,
): Promise<ShareCardData | null> {
  const { languages, timeZone } = await ctx.settings();
  const { lang } = key;
  if (!languages.includes(lang)) return null;
  const board = await ctx.board();
  const printed = (slot: string) => ({
    slot,
    label: clockOf(slotStart(slot), timeZone),
    day: dayOf(slotStart(slot), timeZone),
  });
  if (key.kind === "topic") {
    if (board === null) return null;
    const row = await ctx.db
      .select({ id: topics.id })
      .from(topics)
      .where(and(eq(topics.slug, key.slug), isNull(topics.mergedInto)))
      .get();
    const [wave] = row === undefined ? [] : await wavesAt(ctx, board, [row.id]);
    if (wave === undefined) return null;
    return {
      card: "topic",
      lang,
      edition: printed(board),
      slug: wave.slug,
      rank: wave.rank,
      state: wave.state,
      headline: headline(wave, lang),
      height: wave.height,
      sourceCount: wave.sourceCount,
      echoCount: wave.echoCount,
    };
  }
  if (key.card === "about") return { card: "about", lang };
  if (key.card === "track_record") {
    const { score, marks, firstDueAt } = await trackRecord(ctx);
    const decided = marks.flatMap(({ mark }) =>
      mark === "hit" || mark === "partial" || mark === "miss" ? [mark] : [],
    );
    return { card: "track_record", lang, score, marks: decided, firstDueAt };
  }
  const latest: Edition | null = await edition(ctx);
  return {
    card: "front",
    lang,
    edition: latest === null ? null : printed(latest.slot),
    waveCount: latest?.waveCount ?? 0,
    formedToday: latest?.formedToday ?? 0,
    top: (latest?.ranking ?? [])
      .slice(0, 3)
      .map((row) => ({ headline: headline(row, lang), height: row.height })),
  };
}
