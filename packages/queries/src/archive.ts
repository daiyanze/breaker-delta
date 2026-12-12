/**
 * The archive before 1.0 (ADR 0029, item 9): the old editions the import
 * brought in, by day in the site's time zone. An old edition is a slot of
 * the import's published summaries (`writer = 'pre-1.0'`); its entries are
 * the imported topics with a summary at that slot, titled by that summary's
 * own texts. Nothing measured is read.
 */
import type { Archive, LocalizedText } from "@bd/contracts";
import { sql } from "drizzle-orm";
import { among, type QueryContext } from "./context.ts";
import { dayOf, instant } from "./time.ts";

/** The writer of the import's summaries (`LEGACY_SOURCE` in the pipeline). */
const LEGACY_WRITER = "pre-1.0";
const LANGS = new Set(["en", "zh", "ja"]);

export async function archive(
  ctx: QueryContext,
  opts: { day?: string } = {},
): Promise<Archive | null> {
  const [{ timeZone }, rows] = await Promise.all([
    ctx.settings(),
    ctx.db.values<[string, number, string, number, string]>(sql`
      SELECT s.id, s.version, s.slot, s.created_at, t.slug FROM summaries s
      JOIN topics t ON t.id = s.topic_id
      WHERE s.writer = ${LEGACY_WRITER} AND s.status = 'published'
        AND t.imported_from IS NOT NULL AND t.merged_into IS NULL
        AND EXISTS (SELECT 1 FROM summary_texts x WHERE x.summary_id = s.id
          AND x.lang IN ('en', 'zh', 'ja') AND trim(x.title) <> '')
      ORDER BY s.created_at, t.slug`),
  ]);
  if (rows.length === 0) return null;
  const counts = new Map<string, number>();
  for (const [, , , at] of rows) {
    const day = dayOf(at, timeZone);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const days = [...counts]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([day, appearances]) => ({ day, appearances }));
  const day = opts.day ?? days[0]?.day;
  if (day === undefined || !counts.has(day)) return null;

  const shown = rows.filter(([, , , at]) => dayOf(at, timeZone) === day);
  const texts = await ctx.db.values<[string, string, string]>(sql`
    SELECT summary_id, lang, title FROM summary_texts
    WHERE summary_id IN ${among(shown.map(([id]) => id))} ORDER BY summary_id, lang`);
  const titles = new Map<string, LocalizedText[]>();
  for (const [id, lang, title] of texts) {
    if (!LANGS.has(lang) || title.trim() === "") continue;
    const list = titles.get(id) ?? [];
    list.push({ lang: lang as LocalizedText["lang"], text: title });
    titles.set(id, list);
  }
  const editions: Archive["editions"] = [];
  for (const [id, version, slot, at, slug] of shown) {
    const headlines = titles.get(id);
    if (headlines === undefined) continue;
    let edition = editions.find((e) => e.slot === slot);
    if (edition === undefined) {
      edition = { slot, at: instant(at, timeZone), entries: [] };
      editions.push(edition);
    }
    edition.entries.push({ slug, version, headlines });
  }
  const [first, ...rest] = editions;
  if (first === undefined) return null;
  return { days, day, editions: [first, ...rest] };
}
