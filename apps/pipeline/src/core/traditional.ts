/**
 * Traditional Chinese (ADR 0032). The model writes `zh-Hant` itself, in
 * Taiwan's wording, when the languages setting has it (owner, 2026-12-14).
 * A summary written without it (before Traditional was turned on) gets a
 * Traditional text converted from the Simplified one with `@bd/zh-hant`, in
 * the same write: a summary's texts (`commit.ts`), a correction's notes
 * (`summary-corrections.ts`) and an imported old summary
 * (`legacy-import.ts`). A Traditional row is a row of its own, never an edit
 * of the Simplified one (invariant 4).
 *
 * The `traditional` step adds the Traditional row to texts written before
 * this, `TRADITIONAL_BATCH` a run, until none is left: after that it is one
 * read a run that finds nothing. The batch is set here like
 * `LEGACY_BATCH`: it is the size of one catch-up, not a behaviour to tune.
 *
 * Predictions and verdicts are not converted: a criterion is registered
 * once with a hash of its text (invariant 5), and a verdict's reason is
 * shown in the criterion's language.
 */
import { toTraditional } from "@bd/zh-hant";
import { sql } from "drizzle-orm";
import type { Step } from "./runner.ts";

/** Rows of each table converted in one run. */
export const TRADITIONAL_BATCH = 200;

/**
 * `texts` with a Traditional Chinese one after the Simplified one, when
 * there is a Simplified one and no Traditional one yet. Every string field
 * but `lang` is converted; other fields are kept.
 */
export function withTraditional<T extends { lang: string }>(texts: readonly T[]): T[] {
  const at = texts.findIndex((t) => t.lang === "zh");
  const zh = texts[at];
  if (zh === undefined || texts.some((t) => t.lang === "zh-Hant")) return [...texts];
  const hant = Object.fromEntries(
    Object.entries(zh).map(([key, value]) => [
      key,
      key === "lang" ? "zh-Hant" : typeof value === "string" ? toTraditional(value) : value,
    ]),
  ) as T;
  return [...texts.slice(0, at + 1), hant, ...texts.slice(at + 1)];
}

export interface TraditionalOutput {
  summaries: number;
  corrections: number;
}

export function traditionalStep(): Step {
  return {
    name: "traditional",
    async run(ctx): Promise<TraditionalOutput> {
      const summaries = await ctx.db.values<[string, string, string]>(sql`
        SELECT x.summary_id, x.title, x.body FROM summary_texts x
        WHERE x.lang = 'zh' AND NOT EXISTS (SELECT 1 FROM summary_texts h
          WHERE h.summary_id = x.summary_id AND h.lang = 'zh-Hant')
        ORDER BY x.summary_id LIMIT ${TRADITIONAL_BATCH}`);
      const notes = await ctx.db.values<[string, string]>(sql`
        SELECT x.correction_id, x.text FROM correction_texts x
        WHERE x.lang = 'zh' AND NOT EXISTS (SELECT 1 FROM correction_texts h
          WHERE h.correction_id = x.correction_id AND h.lang = 'zh-Hant')
        ORDER BY x.correction_id LIMIT ${TRADITIONAL_BATCH}`);
      const writes = [
        // DO NOTHING: a summary committed since the read already has its row.
        ...summaries.map(([id, title, body]) =>
          ctx.db.run(sql`INSERT INTO summary_texts (summary_id, lang, title, body)
            VALUES (${id}, 'zh-Hant', ${toTraditional(title)}, ${toTraditional(body)})
            ON CONFLICT DO NOTHING`),
        ),
        ...notes.map(([id, text]) =>
          ctx.db.run(sql`INSERT INTO correction_texts (correction_id, lang, text)
            VALUES (${id}, 'zh-Hant', ${toTraditional(text)})
            ON CONFLICT DO NOTHING`),
        ),
      ];
      const [head, ...rest] = writes;
      if (head) await ctx.db.batch([head, ...rest]);
      return { summaries: summaries.length, corrections: notes.length };
    },
  };
}
