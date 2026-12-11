/**
 * The pre-1.0 import (ADR 0029): the old program's topics become frozen v1
 * topics, each old appearance a published summary, each old link that still
 * answers an echo.
 *
 * **Started by a file.** `scripts/legacy-export.ts` writes the export; the
 * owner puts it in the blob store at `LEGACY_KEY`. While it is there, each
 * run's last step imports the next `LEGACY_BATCH` appearances not yet
 * imported, oldest topic first, until none is left. With no file the step
 * reads one key and writes nothing.
 *
 * **Safe to run again.** Ids come from the export: a topic's from its old
 * key, a summary's from the key and its edition. An appearance whose summary
 * exists is skipped, so the same or a newer export adds only what is new: a
 * new appearance of a known topic becomes its next summary version.
 *
 * **Rows** (decisions 1 to 5):
 *
 * - `topics`: `imported_from = 'pre-1.0'`, `state = 'flat'`, created and
 *   formed at its first appearance, gone flat `calmAfterDays` after its last
 *   (moved on by a later appearance). Its slug is made as assign makes one
 *   (`freeSlug`) from the English title of its first appearance, and the
 *   old slug is kept in `legacy_slug`, whose address answers 301 to it.
 *   No wave point, no event, no prediction: it is on no board and in no
 *   change feed, mail or record.
 * - `summaries`: version 1, 2, … in the order the topic appeared,
 *   `writer = 'pre-1.0'`, `unverified`, no model, no source text read, at
 *   the old edition's slot. `summary_texts` in each language the old item
 *   had. `summary_evidence`: the echoes of its links.
 * - `echoes`: each link is normalised (`normaliseUrl`); a URL that is
 *   already an echo is cited as it is, with its own group and topic; any
 *   other is fetched once (`fetchPageTitle`) and, when it answers with a
 *   title, stored in the `pre-1.0` group with that title, first seen at the
 *   old edition, in the imported topic. A link that does not answer is
 *   counted and dropped: no model-chosen URL is stored unfetched, and no old
 *   source name is stored at all (invariant 2).
 *
 * The fetched titles are data (invariant 6): they go into `echoes.title`
 * only. The output holds counts, never URLs or titles.
 *
 * Invariant 1 and 9 exceptions (ADR 0029, "Exceptions"): the state and dates
 * above are set here, not by `@bd/core`, and the batch size and the slot
 * times are constants of this one-off job.
 */
import { normaliseUrl } from "@bd/core";
import type { Blobs } from "@bd/ports";
import { sql } from "drizzle-orm";
import { fetchPageTitle, type PageResult } from "../sources/page.ts";
import { freeSlug } from "./assign.ts";
import { echoId, MAX_TITLE } from "./ingest.ts";
import type { Step } from "./runner.ts";
import { readSettings } from "./settings.ts";

/** The value of `topics.imported_from` and of `summaries.writer`. */
export const LEGACY_SOURCE = "pre-1.0";
/** The source group every fetched pre-1.0 link belongs to. */
export const LEGACY_GROUP = "pre-1.0";
/** Where the owner puts the export in the blob store. */
export const LEGACY_KEY = "legacy/pre-1.0.json";
/** Appearances imported per run: about two links each, so about 50 fetches. */
export const LEGACY_BATCH = 25;

const DAY = 86_400_000;

export interface LegacyText {
  lang: "zh" | "en" | "ja";
  title: string;
  body: string;
}

export interface LegacyAppearance {
  /** The old edition's id, as in its old address: `2026-12-10-morning`. */
  edition: string;
  texts: LegacyText[];
  links: string[];
}

export interface LegacyExport {
  source: typeof LEGACY_SOURCE;
  editions: { id: string; slot: string; at: number }[];
  /** `key` is the old topic key (`arc:…`, `led:…`, `own:…`), `slug` the old slug. */
  topics: { key: string; slug: string; appearances: LegacyAppearance[] }[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isStr = (v: unknown, min = 1): v is string => typeof v === "string" && v.length >= min;

/**
 * The export, checked field by field (the pipeline core has no schema
 * library; `@bd/contracts` is for the read and model contracts). Throws on
 * the first field that does not fit, naming it.
 */
export function parseLegacyExport(value: unknown): LegacyExport {
  const fail = (where: string): never => {
    throw new Error(`legacy export: bad ${where}`);
  };
  if (!isObj(value) || value.source !== LEGACY_SOURCE) fail("source");
  const v = value as Record<string, unknown>;
  if (!Array.isArray(v.editions) || !Array.isArray(v.topics)) fail("shape");
  const editions = (v.editions as unknown[]).map((e, i) => {
    if (
      !isObj(e) ||
      !isStr(e.id) ||
      !/^\d{4}-\d{2}-\d{2}-\w+$/.test(e.id) ||
      !isStr(e.slot) ||
      !/^\d{8}T\d{4}$/.test(e.slot) ||
      !Number.isInteger(e.at)
    ) {
      return fail(`edition ${i}`);
    }
    return { id: e.id, slot: e.slot, at: e.at as number };
  });
  const known = new Set(editions.map((e) => e.id));
  const topics = (v.topics as unknown[]).map((t, i) => {
    if (!isObj(t) || !isStr(t.key) || !isStr(t.slug) || !Array.isArray(t.appearances)) {
      return fail(`topic ${i}`);
    }
    if (t.appearances.length === 0) fail(`topic ${i} appearances`);
    const appearances = (t.appearances as unknown[]).map((a, j) => {
      const where = `topic ${i} appearance ${j}`;
      if (!isObj(a) || !isStr(a.edition) || !known.has(a.edition)) return fail(where);
      if (!Array.isArray(a.texts) || a.texts.length === 0 || !Array.isArray(a.links)) {
        return fail(where);
      }
      const texts = (a.texts as unknown[]).map((x) => {
        if (
          !isObj(x) ||
          !(x.lang === "zh" || x.lang === "en" || x.lang === "ja") ||
          !isStr(x.title) ||
          x.title.trim() === "" ||
          !isStr(x.body, 0)
        ) {
          return fail(`${where} text`);
        }
        return { lang: x.lang, title: x.title, body: x.body } as LegacyText;
      });
      const links = (a.links as unknown[]).filter((l): l is string => isStr(l));
      return { edition: a.edition, texts, links };
    });
    return { key: t.key, slug: t.slug, appearances };
  });
  return { source: LEGACY_SOURCE, editions, topics };
}

export interface LegacyImportOutput {
  /** False when there is no export in the blob store. */
  pending: boolean;
  /** Appearances imported this run. */
  imported: number;
  /** Appearances still to import after this run. */
  remaining: number;
  topics: number;
  echoes: number;
  /** Links already stored as echoes, cited as they are. */
  known: number;
  /** Links that were refused, did not answer or had no title. */
  dropped: number;
}

async function hash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 24);
}

export const legacyTopicId = async (key: string) => `tpre${await hash(`topic|${key}`)}`;
export const legacySummaryId = async (key: string, edition: string) =>
  `spre${await hash(`summary|${key}|${edition}`)}`;

export interface LegacyImportDeps {
  blobs: Blobs;
  fetch: typeof fetch;
  /** Left out, `fetchPageTitle`; tests pass their own. */
  fetchTitle?: (url: string) => Promise<PageResult>;
}

export function legacyImportStep(deps: LegacyImportDeps): Step {
  return {
    name: "legacy-import",
    async run(ctx): Promise<LegacyImportOutput> {
      const none = {
        imported: 0,
        remaining: 0,
        topics: 0,
        echoes: 0,
        known: 0,
        dropped: 0,
      };
      const raw = await deps.blobs.get(LEGACY_KEY);
      if (raw === null) return { pending: false, ...none };
      const data = parseLegacyExport(JSON.parse(new TextDecoder().decode(raw)));
      const editions = new Map(data.editions.map((e) => [e.id, e]));
      const { settings } = await readSettings(ctx.db, ctx.now());
      const fetchTitle =
        deps.fetchTitle ??
        ((url: string) =>
          fetchPageTitle(url, {
            timeoutMs: settings.fetchTimeoutSeconds * 1000,
            maxBytes: settings.enrichPageMaxKB * 1024,
            maxChars: MAX_TITLE,
            fetch: deps.fetch,
          }));

      const done = new Set(
        (
          await ctx.db.values<[string]>(
            sql`SELECT id FROM summaries WHERE writer = ${LEGACY_SOURCE}`,
          )
        ).map(([id]) => id),
      );
      const work: {
        topic: LegacyExport["topics"][number];
        index: number;
        summaryId: string;
      }[] = [];
      for (const topic of data.topics) {
        for (const [index, a] of topic.appearances.entries()) {
          const summaryId = await legacySummaryId(topic.key, a.edition);
          if (!done.has(summaryId)) work.push({ topic, index, summaryId });
        }
      }
      if (work.length === 0) return { pending: true, ...none };

      await ctx.db.run(sql`INSERT INTO source_groups (id, name, layer, enabled)
        VALUES (${LEGACY_GROUP}, 'Breaker Delta before 1.0', 1, 0) ON CONFLICT (id) DO NOTHING`);

      const out = { ...none };
      for (const { topic, index, summaryId } of work.slice(0, LEGACY_BATCH)) {
        const a = topic.appearances[index];
        const edition = editions.get(a?.edition ?? "");
        if (!a || !edition) throw new Error(`appearance without its edition: ${a?.edition}`);
        const topicId = await legacyTopicId(topic.key);
        const first = editions.get(topic.appearances[0]?.edition ?? "") ?? edition;
        const lastAt = edition.at;
        const writes: Parameters<typeof ctx.db.batch>[0][number][] = [];

        const existing = await ctx.db.values<[number | null]>(
          sql`SELECT max(version) FROM summaries WHERE topic_id = ${topicId}`,
        );
        const topicExists =
          (await ctx.db.values(sql`SELECT 1 FROM topics WHERE id = ${topicId}`)).length > 0;
        const wentFlat = lastAt + settings.calmAfterDays * DAY;
        if (!topicExists) {
          const firstTexts = topic.appearances[0]?.texts ?? a.texts;
          const en = firstTexts.find((x) => x.lang === "en")?.title;
          const name = en ?? firstTexts[0]?.title ?? topicId;
          const slug = await freeSlug(ctx.db, name, topicId, new Set());
          writes.push(
            ctx.db.run(sql`INSERT INTO topics
              (id, slug, name, state, created_at, formed_at, went_flat_at, imported_from,
                legacy_slug)
              VALUES (${topicId}, ${slug}, ${name}, 'flat', ${first.at}, ${first.at},
                ${wentFlat}, ${LEGACY_SOURCE}, ${topic.slug})`),
          );
          out.topics += 1;
        } else {
          writes.push(
            ctx.db.run(sql`UPDATE topics SET went_flat_at = max(went_flat_at, ${wentFlat})
              WHERE id = ${topicId} AND imported_from = ${LEGACY_SOURCE}`),
          );
        }

        const cited = new Set<string>();
        for (const link of a.links) {
          const url = normaliseUrl(link);
          if (url === null) {
            out.dropped += 1;
            continue;
          }
          const id = await echoId(url);
          if (cited.has(id)) continue;
          const known = await ctx.db.values(sql`SELECT 1 FROM echoes WHERE url = ${url}`);
          if (known.length > 0) {
            out.known += 1;
            cited.add(id);
            continue;
          }
          const got = await fetchTitle(url);
          if (!got.ok) {
            out.dropped += 1;
            continue;
          }
          writes.push(
            ctx.db.run(sql`INSERT INTO echoes
              (id, url, group_id, title, lang, first_seen_at, first_slot, topic_id)
              VALUES (${id}, ${url}, ${LEGACY_GROUP}, ${got.text}, 'und', ${edition.at},
                ${edition.slot}, ${topicId})
              ON CONFLICT (url) DO NOTHING`),
          );
          out.echoes += 1;
          cited.add(id);
        }

        const version = (existing[0]?.[0] ?? 0) + 1;
        writes.push(
          ctx.db.run(sql`INSERT INTO summaries
            (id, topic_id, version, status, reason, writer, unverified, source_text_read,
              risk_flags, slot, created_at)
            VALUES (${summaryId}, ${topicId}, ${version}, 'published',
              ${version === 1 ? "formed" : "new_echoes"}, ${LEGACY_SOURCE}, 1, 0, '[]',
              ${edition.slot}, ${edition.at})`),
          ...a.texts.map((t) =>
            ctx.db.run(sql`INSERT INTO summary_texts (summary_id, lang, title, body)
              VALUES (${summaryId}, ${t.lang}, ${t.title}, ${t.body})`),
          ),
          ...[...cited].map((echo) =>
            ctx.db.run(sql`INSERT INTO summary_evidence (summary_id, echo_id)
              VALUES (${summaryId}, ${echo})`),
          ),
        );
        // One transaction per appearance: a failure leaves it to the next run whole.
        const [head, ...rest] = writes;
        if (head) await ctx.db.batch([head, ...rest]);
        out.imported += 1;
      }
      return { pending: true, ...out, remaining: work.length - out.imported };
    },
  };
}
