/**
 * The page of a topic imported from before 1.0 (ADR 0029, decision 8): its
 * old texts, newest last, and the echoes they cite. Nothing measured: no
 * height, rank, count, history or test. Its appearances are its published
 * versions: an appearance whose every text failed the import's checks is a
 * discarded summary and is not counted. The heading is the latest
 * version's title; the slug was made from the first's.
 */
import type { ImportedTopicPage, LocalizedText } from "@bd/contracts";
import { sql } from "drizzle-orm";
import type { QueryContext } from "./context.ts";
import { echoItems, echoRows } from "./echoes.ts";
import { instant } from "./time.ts";

const LANGS = new Set(["en", "zh", "ja"]);

export async function importedPage(
  ctx: QueryContext,
  row: { id: string; slug: string },
): Promise<ImportedTopicPage | null> {
  // Statements that need nothing from each other go out together (lesson L44).
  const [{ timeZone }, versions, echoed, board] = await Promise.all([
    ctx.settings(),
    ctx.db.values<[string, number, number]>(sql`
      SELECT id, version, created_at FROM summaries
      WHERE topic_id = ${row.id} AND status = 'published' ORDER BY version`),
    echoRows(
      ctx,
      sql`(e.topic_id = ${row.id} OR e.id IN (SELECT se.echo_id FROM summary_evidence se
        JOIN summaries s ON s.id = se.summary_id
        WHERE s.topic_id = ${row.id} AND s.status = 'published'))`,
    ),
    ctx.board(),
  ]);
  const time = (ms: number) => instant(ms, timeZone);
  const latest = versions.at(-1);
  const first = versions[0];
  if (latest === undefined || first === undefined) return null;
  const [latestId, latestVersion, latestAt] = latest;
  const [texts, cited] = await Promise.all([
    ctx.db.values<[string, string, string]>(sql`
      SELECT lang, title, body FROM summary_texts WHERE summary_id = ${latestId} ORDER BY lang`),
    ctx.db.values<[string]>(sql`
      SELECT echo_id FROM summary_evidence WHERE summary_id = ${latestId} ORDER BY echo_id`),
  ]);
  const shown = texts.filter(
    ([lang, title, body]) => LANGS.has(lang) && title.trim() !== "" && body.trim() !== "",
  );
  if (shown.length === 0) return null;
  const clippings = await echoItems(ctx, board ?? "", echoed.rows.reverse());
  const headlines: LocalizedText[] = shown.map(([lang, title]) => ({
    lang: lang as LocalizedText["lang"],
    text: title,
  }));
  const zh = headlines.find((h) => h.lang === "zh") ?? headlines[0];
  const firstClipping = clippings[0];
  return {
    id: row.id,
    slug: row.slug,
    headlines,
    shortTitles: [],
    // The first source's own headline, as for any topic; with none, the old
    // Chinese title, in the language it was written in.
    sourceHeadline: firstClipping?.title ?? { lang: zh?.lang ?? "zh", text: zh?.text ?? row.slug },
    importedFrom: "pre-1.0",
    firstSeenAt: time(first[2]),
    lastSeenAt: time(latestAt),
    appearances: versions.map(([, version, at]) => ({ at: time(at), version })),
    summary: {
      version: latestVersion,
      publishedAt: time(latestAt),
      texts: shown.map(([lang, title, body]) => ({
        lang: lang as LocalizedText["lang"],
        title,
        body,
      })),
      evidenceEchoIds: cited.map(([id]) => id).filter((id) => clippings.some((c) => c.id === id)),
    },
    earlierVersions: versions
      .slice(0, -1)
      .reverse()
      .map(([, version, at]) => ({ version, publishedAt: time(at) })),
    clippings,
  };
}
