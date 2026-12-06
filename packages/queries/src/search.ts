/**
 * Search (#142's query): waves by their headlines and summary, echoes of the
 * last 14 days by their source's own title, sources by name and description.
 *
 * What matches is decided here, case-insensitively and with the range of
 * each match. The database only narrows the rows: it compares the longest
 * part of the query whose case SQLite's `lower` folds as well (ASCII, and
 * letters with no case), so it never drops a row that would match. Not
 * `LIKE`: D1 refuses patterns over 50 bytes.
 */
import type { SearchResult } from "@bd/contracts";
import { summaries, summaryTexts, topics } from "@bd/db";
import { and, eq, isNotNull, isNull, or, type SQL, sql } from "drizzle-orm";
import { among, inSite, type QueryContext } from "./context.ts";
import { type EchoRow, echoItems, echoRows } from "./echoes.ts";
import { testsAt } from "./record.ts";
import { sourcesWhere } from "./sources.ts";
import { addDays, dayOf, dayRange, instant } from "./time.ts";
import { latestVersion, peaksOf, topicRef, type Wave, wavesAt, withheld } from "./waves.ts";

type Match = SearchResult["waves"][number]["matches"][number];

const ascii = (ch: string) => ch.charCodeAt(0) < 128;

/**
 * Lower case that keeps every character's length, so ranges still fit the
 * text, and makes no ASCII letter of another one (the Kelvin sign): SQLite
 * would not, and the database must not drop a row this would match.
 */
function fold(text: string): string {
  let out = "";
  for (const ch of text) {
    const low = ch.toLowerCase();
    out += low.length === ch.length && ascii(low) === ascii(ch) ? low : ch;
  }
  return out;
}

/** Every place `needle` (folded) is in `text`, in UTF-16 units. */
export function rangesIn(text: string, needle: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  if (needle === "") return out;
  const hay = fold(text);
  for (let at = hay.indexOf(needle); at >= 0; at = hay.indexOf(needle, at + needle.length)) {
    out.push({ start: at, end: at + needle.length });
  }
  return out;
}

/** The longest run of the folded query that SQLite folds the same way. */
export function narrowBy(needle: string): string {
  const same = (ch: string) => ascii(ch) || (ch.toUpperCase() === ch && ch.toLowerCase() === ch);
  let best = "";
  let run = "";
  for (const ch of needle) {
    run = same(ch) ? run + ch : "";
    if (run.length > best.length) best = run;
  }
  return best;
}

const matchesIn = (
  field: Match["field"],
  texts: readonly { lang: string; text: string }[],
  needle: string,
): Match[] =>
  texts.flatMap(({ lang, text }) =>
    rangesIn(text, needle).map((range) => ({ field, lang, ...range })),
  );

/** The waves whose latest shown summary, or whose source's title, may match. */
async function waveMatches(ctx: QueryContext, slot: string, needle: string, part: string) {
  const { languages } = await ctx.settings();
  const has = (column: SQL) => sql`instr(lower(${column}), ${part}) > 0`;
  const texts = await ctx.db
    .select({
      topicId: summaries.topicId,
      lang: summaryTexts.lang,
      body: summaryTexts.body,
    })
    .from(summaries)
    .innerJoin(summaryTexts, eq(summaryTexts.summaryId, summaries.id))
    .innerJoin(topics, eq(topics.id, summaries.topicId))
    .where(
      and(
        isNull(topics.mergedInto),
        isNotNull(topics.formedAt),
        latestVersion(slot),
        sql`NOT ${withheld(slot)}`,
        sql`${summaryTexts.lang} IN ${among(languages)}`,
        or(has(sql`${summaryTexts.title}`), has(sql`${summaryTexts.body}`)),
      ),
    );
  const bodies = new Map<string, { lang: string; text: string }[]>();
  for (const { topicId, lang, body } of texts) {
    bodies.set(topicId, [...(bodies.get(topicId) ?? []), { lang, text: body }]);
  }
  // A wave with no headline goes by its source's own title.
  const titled = await ctx.db.values<[string]>(sql`
    SELECT DISTINCT e.topic_id FROM echoes e JOIN topics t ON t.id = e.topic_id
    WHERE t.formed_at IS NOT NULL AND t.merged_into IS NULL AND e.first_slot <= ${slot}
      AND ${has(sql`e.title`)}`);
  const ids = [...new Set([...bodies.keys(), ...titled.map(([id]) => id)])];
  const waves = await wavesAt(ctx, slot, ids);
  return waves.flatMap((wave) => {
    const names = wave.headlines.length > 0 ? wave.headlines : [wave.sourceHeadline];
    const matches = [
      ...matchesIn("headline", names, needle),
      ...matchesIn("summary", inSite(bodies.get(wave.id) ?? [], languages), needle),
    ];
    return matches.length === 0 ? [] : [{ wave, matches }];
  });
}

/** Up waves first, tallest on top; then flat ones, the last to go flat first. */
const order = (a: { wave: Wave }, b: { wave: Wave }) =>
  Number(a.wave.state === "flat") - Number(b.wave.state === "flat") ||
  (b.wave.wentFlatAt ?? 0) - (a.wave.wentFlatAt ?? 0) ||
  b.wave.height - a.wave.height ||
  (a.wave.id < b.wave.id ? -1 : 1);

export async function search(ctx: QueryContext, query: string): Promise<SearchResult> {
  const needle = fold(query.trim());
  const board = await ctx.board();
  const { feedLimit, languages, timeZone } = await ctx.settings();
  const found =
    needle === ""
      ? []
      : await sourcesWhere(
          ctx,
          (s) =>
            rangesIn(s.name, needle).length > 0 ||
            matchesIn("description", inSite(s.description, languages), needle).length > 0,
        );
  // A group's name is in no language of its own.
  const named = found.map((s) => ({
    ...s,
    matches: [
      ...matchesIn("name", [{ lang: "und", text: s.name }], needle),
      ...matchesIn("description", inSite(s.description, languages), needle),
    ],
  }));
  if (needle === "" || board === null) {
    return {
      query,
      counts: { waves: 0, echoes: 0, sources: named.length },
      waves: [],
      echoes: [],
      sources: named,
    };
  }
  const part = narrowBy(needle);
  const waves = (await waveMatches(ctx, board, needle, part)).sort(order);
  const ids = waves.map((w) => w.wave.id);
  const peaks = await peaksOf(ctx, board, ids);
  const due = new Map(
    (await testsAt(ctx, board, { topicIds: ids })).map((t) => [t.topicId, t.dueAt]),
  );

  const since = dayRange(addDays(dayOf(ctx.now, timeZone), -13), timeZone).from;
  const { rows } = await echoRows(
    ctx,
    sql`e.first_seen_at >= ${since} AND e.first_slot <= ${board}
      AND instr(lower(e.title), ${part}) > 0`,
  );
  const hit = rows.filter((r) => rangesIn(r.title, needle).length > 0);
  const listed: EchoRow[] = hit.slice(0, feedLimit);
  const items = await echoItems(ctx, board, listed);
  return {
    query,
    counts: { waves: waves.length, echoes: hit.length, sources: named.length },
    waves: waves.map(({ wave, matches }) => {
      const dueAt = due.get(wave.id);
      return {
        ...topicRef(wave),
        formedAt: instant(wave.formedAt, timeZone),
        peakHeight: peaks.get(wave.id)?.height ?? wave.height,
        wentFlatAt: wave.wentFlatAt === null ? null : instant(wave.wentFlatAt, timeZone),
        dueAt: dueAt === undefined ? null : instant(dueAt, timeZone),
        sourceCount: wave.sourceCount,
        echoCount: wave.echoCount,
        matches,
      };
    }),
    echoes: items.map((item) => ({ ...item, matches: matchesIn("title", [item.title], needle) })),
    sources: named,
  };
}
