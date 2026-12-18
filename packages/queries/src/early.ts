/**
 * Early signals as of one run (#677): topics that are not a wave by that
 * run, whose latest attention round (`topic_attention`, scored by the
 * pipeline's `attend` step) reached `earlyThreshold`, and that had a new
 * echo within `staleHours`. Highest score first, at most `earlyShown`.
 *
 * With `waveAlgorithm` `radar` (ADR 0038, section 7) the band is radar's
 * resonances instead (`resonancesAt`): highest early score first, at most
 * `earlyShown`, each with its event facts; `score` is still its latest
 * attention round (0 with none, when the gate is off).
 *
 * An early signal is unconfirmed: it has no summary and shows no model
 * text. It is named by one of its own echoes' titles and links to that
 * echo's URL, both from the stored row (invariant 2).
 */
import type { EarlySignal, EventFacts } from "@bd/contracts";
import { roundScore, slotStart } from "@bd/core";
import { sql } from "drizzle-orm";
import { among, type QueryContext } from "./context.ts";
import { groupNames } from "./echoes.ts";
import { resonancesAt } from "./events.ts";
import { headlineText } from "./headline.ts";
import { instant } from "./time.ts";

const HOUR_MS = 3_600_000;

export async function earlySignals(ctx: QueryContext, slot: string): Promise<EarlySignal[]> {
  const { earlyThreshold, earlyShown, staleHours, waveThreshold, timeZone } = await ctx.settings();
  const resonances = await resonancesAt(ctx, slot, earlyShown);
  if (resonances === null && (earlyThreshold === 0 || earlyShown === 0)) return [];
  const at = slotStart(slot);
  const radar = resonances === null ? null : new Map(resonances.map((r) => [r.id, r]));
  // Each topic's latest round by this run: its rows of the highest slot. A
  // topic that formed by this run, or was merged away, is not a signal; nor
  // is one scored as a wave candidate (as many participants as a wave needs).
  const votes = await ctx.db.values<[string, number, number]>(sql`
    SELECT a.topic_id, a.score, a.participants FROM topic_attention a
    JOIN topics t ON t.id = a.topic_id
    WHERE a.slot = (SELECT MAX(b.slot) FROM topic_attention b
        WHERE b.topic_id = a.topic_id AND b.slot <= ${slot})
      AND ${
        radar === null
          ? sql`(t.formed_at IS NULL OR t.formed_at > ${at})
      AND t.merged_into IS NULL
      AND a.participants < ${waveThreshold}`
          : sql`a.topic_id IN ${among([...radar.keys()])}`
      }
    ORDER BY a.topic_id, a.vote`);
  const rounds = new Map<string, { scores: number[]; participants: number }>();
  for (const [id, score, participants] of votes) {
    const round = rounds.get(id) ?? { scores: [], participants };
    round.scores.push(score);
    rounds.set(id, round);
  }
  type Passed = { id: string; score: number; participants: number; event: EventFacts | null };
  const passed: Passed[] =
    radar === null
      ? [...rounds].flatMap(([id, r]) => {
          const score = roundScore(r.scores);
          return score !== null && score >= earlyThreshold
            ? [{ id, score, participants: r.participants, event: null }]
            : [];
        })
      : [...radar.values()].map((r) => ({
          id: r.id,
          score: roundScore(rounds.get(r.id)?.scores ?? []) ?? 0,
          participants: r.participants,
          event: r.facts,
        }));
  if (passed.length === 0) return [];
  const ids = passed.map((r) => r.id);

  // Each topic's echoes by this run: how many, the first and last sighting,
  // and the echo that names it. A title with a link in it names it last, as
  // for a wave's own headline (`sourceHeadlines` in waves.ts).
  type Row = [string, number, number, number, string, string, string, string, string];
  const rows = await ctx.db.values<Row>(sql`
    SELECT topic_id, n, first, last, id, group_id, url, lang, title FROM (
      SELECT e.topic_id, e.id, e.group_id, e.url, e.lang, e.title,
        count(*) OVER (PARTITION BY e.topic_id) AS n,
        min(e.first_seen_at) OVER (PARTITION BY e.topic_id) AS first,
        max(e.first_seen_at) OVER (PARTITION BY e.topic_id) AS last,
        row_number() OVER (PARTITION BY e.topic_id ORDER BY e.title = '',
          (instr(lower(e.title), 'http://') > 0 OR instr(lower(e.title), 'https://') > 0
            OR instr(lower(e.title), 'www.') > 0),
          e.first_seen_at, e.id) AS k
      FROM echoes e WHERE e.topic_id IN ${among(ids)} AND e.first_slot <= ${slot}
    ) WHERE k = 1 AND title <> ''`);
  const fresh = at - staleHours * HOUR_MS;
  const nameOf = await groupNames(ctx);
  const byId = new Map(rows.map((r) => [r[0], r]));
  const out: (EarlySignal & { first: number })[] = [];
  for (const r of passed) {
    const row = byId.get(r.id);
    if (row === undefined) continue;
    const [, n, first, last, , groupId, url, lang, title] = row;
    // radar's states already let a quiet resonance ebb.
    if (radar === null && staleHours > 0 && last < fresh) continue;
    out.push({
      id: r.id,
      sourceHeadline: { lang, text: headlineText(title) },
      url,
      groupName: nameOf(groupId),
      firstSeenAt: instant(first, timeZone),
      sourceCount: Math.max(1, r.participants),
      echoCount: n,
      score: r.score,
      event: r.event,
      first,
    });
  }
  const early = (s: { event: EventFacts | null }) => s.event?.early ?? 0;
  return out
    .sort((a, b) =>
      radar === null
        ? b.score - a.score || b.first - a.first || (a.id < b.id ? -1 : 1)
        : early(b) - early(a) || (a.id < b.id ? -1 : 1),
    )
    .slice(0, earlyShown)
    .map(({ first: _, ...signal }) => signal);
}
