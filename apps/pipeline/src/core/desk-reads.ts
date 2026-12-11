/**
 * What the desk's tabs read (#140): the source groups for Settings, a topic
 * to correct for Topics, the summary versions for Corrections and the runs
 * for Scans. Reads only, so none writes an audit row; every action the tabs
 * take is one of `DeskActions`' writes, each audited in its own batch.
 *
 * Echo titles are the sources' own text, shown to the editor as text and
 * never sent to a model (invariant 6).
 */
import type { Database, DeskScan, DeskSourceGroup, DeskSummary, DeskTopic } from "@bd/ports";

/** Topics `findTopics` returns at most. */
export const DESK_TOPICS_FOUND = 5;
/** Echoes listed per topic found, newest first. */
export const DESK_TOPIC_ECHOES = 30;
/** Corrections listed per topic found, newest first. */
export const DESK_TOPIC_EDITS = 5;
/** Summary versions the Corrections tab offers. */
export const DESK_SUMMARIES = 50;
/** Runs the Scans tab lists. */
export const DESK_SCANS = 12;

type Titles = { lang: string; text: string }[];

/** The titles of each topic's latest published summary version, by topic id. */
async function latestTitles(database: Database, topicIds: string[]): Promise<Map<string, Titles>> {
  const out = new Map<string, Titles>();
  if (topicIds.length === 0) return out;
  const marks = topicIds.map(() => "?").join(", ");
  const rows = await database.all<{ topicId: string; lang: string; title: string }>(
    `SELECT s.topic_id AS topicId, x.lang AS lang, x.title AS title
     FROM summaries s JOIN summary_texts x ON x.summary_id = s.id
     WHERE s.status = 'published' AND s.topic_id IN (${marks})
       AND s.version = (SELECT MAX(version) FROM summaries
                        WHERE topic_id = s.topic_id AND status = 'published')
     ORDER BY x.lang`,
    ...topicIds,
  );
  for (const r of rows) {
    const list = out.get(r.topicId) ?? [];
    list.push({ lang: r.lang, text: r.title });
    out.set(r.topicId, list);
  }
  return out;
}

export async function readSourceGroups(database: Database): Promise<DeskSourceGroup[]> {
  const rows = await database.all<{
    id: string;
    name: string;
    enabled: number;
    minIntervalMinutes: number;
  }>(
    `SELECT id, name, enabled, min_interval_minutes AS minIntervalMinutes
     FROM source_groups ORDER BY name, id`,
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    enabled: Number(r.enabled) === 1,
    minIntervalMinutes: Number(r.minIntervalMinutes),
  }));
}

/** A topic found, before the desk adds whether it may be deleted (`desk.ts`, #460). */
export type FoundTopic = Omit<DeskTopic, "deletable">;

export async function findDeskTopics(database: Database, query: string): Promise<FoundTopic[]> {
  const q = query.trim();
  if (q === "") return [];
  // A slug first, following merges; then names and published titles.
  const bySlug = await database.first<{ id: string; mergedInto: string | null }>(
    "SELECT id, merged_into AS mergedInto FROM topics WHERE slug = ?",
    q,
  );
  let ids: string[];
  if (bySlug !== null) {
    let id = bySlug.id;
    let next = bySlug.mergedInto;
    for (let hop = 0; next !== null && hop < 10; hop++) {
      id = next;
      const row = await database.first<{ mergedInto: string | null }>(
        "SELECT merged_into AS mergedInto FROM topics WHERE id = ?",
        id,
      );
      next = row?.mergedInto ?? null;
    }
    ids = [id];
  } else {
    // `instr` on `lower`, not `LIKE`: D1 refuses a pattern over 50 bytes.
    // Both sides fold ASCII letters only, as `LIKE` did, so what matches is
    // unchanged.
    const needle = q.replace(/[A-Z]/g, (c) => c.toLowerCase());
    const rows = await database.all<{ id: string }>(
      `SELECT t.id AS id FROM topics t
       WHERE t.merged_into IS NULL AND (
         instr(lower(t.name), ?1) > 0 OR instr(lower(t.slug), ?1) > 0 OR EXISTS (
           SELECT 1 FROM summaries s JOIN summary_texts x ON x.summary_id = s.id
           WHERE s.topic_id = t.id AND s.status = 'published' AND instr(lower(x.title), ?1) > 0))
       ORDER BY COALESCE(t.formed_at, t.created_at) DESC, t.id
       LIMIT ?2`,
      needle,
      DESK_TOPICS_FOUND,
    );
    ids = rows.map((r) => r.id);
  }
  if (ids.length === 0) return [];
  const titles = await latestTitles(database, ids);
  const out: FoundTopic[] = [];
  for (const id of ids) {
    const topic = await database.first<{ id: string; slug: string; name: string; state: string }>(
      "SELECT id, slug, name, state FROM topics WHERE id = ?",
      id,
    );
    if (topic === null) continue;
    const point = await database.first<{ echoCount: number; sourceCount: number }>(
      `SELECT echo_count AS echoCount, source_count AS sourceCount FROM wave_points
       WHERE topic_id = ? ORDER BY slot DESC LIMIT 1`,
      id,
    );
    const echoes = await database.all<{ id: string; title: string; lang: string; group: string }>(
      `SELECT e.id AS id, e.title AS title, e.lang AS lang, COALESCE(g.name, e.group_id) AS "group"
       FROM echoes e LEFT JOIN source_groups g ON g.id = e.group_id
       WHERE e.topic_id = ? ORDER BY e.first_seen_at DESC, e.id LIMIT ?`,
      id,
      DESK_TOPIC_ECHOES,
    );
    const edits = await database.all<{
      kind: DeskTopic["edits"][number]["kind"];
      at: number;
      editor: string;
    }>(
      `SELECT DISTINCT kind, at, editor FROM topic_edits
       WHERE topic_id = ?1 OR other_topic_id = ?1
       ORDER BY at DESC LIMIT ?2`,
      id,
      DESK_TOPIC_EDITS,
    );
    out.push({
      id: topic.id,
      slug: topic.slug,
      name: topic.name,
      state: topic.state === "up" || topic.state === "flat" ? topic.state : "echo",
      titles: titles.get(id) ?? [],
      echoCount: Number(point?.echoCount ?? echoes.length),
      sourceCount: Number(point?.sourceCount ?? new Set(echoes.map((e) => e.group)).size),
      echoes,
      edits: edits.map((e) => ({ kind: e.kind, at: Number(e.at), editor: e.editor })),
    });
  }
  return out;
}

export async function readDeskSummaries(database: Database): Promise<DeskSummary[]> {
  const rows = await database.all<{
    id: string;
    topicId: string;
    slug: string;
    version: number;
    publishedAt: number;
    withdrawn: number;
  }>(
    `SELECT s.id AS id, s.topic_id AS topicId, t.slug AS slug, s.version AS version,
       s.created_at AS publishedAt,
       EXISTS (SELECT 1 FROM corrections c WHERE c.summary_id = s.id AND c.kind = 'withdrawal')
         AS withdrawn
     FROM summaries s JOIN topics t ON t.id = s.topic_id
     WHERE s.status = 'published' AND t.merged_into IS NULL
       AND s.version = (SELECT MAX(version) FROM summaries
                        WHERE topic_id = s.topic_id AND status = 'published')
     ORDER BY s.created_at DESC, s.id LIMIT ?`,
    DESK_SUMMARIES,
  );
  const titles = await latestTitles(
    database,
    rows.map((r) => r.topicId),
  );
  return rows.map((r) => ({
    id: r.id,
    topicId: r.topicId,
    slug: r.slug,
    version: Number(r.version),
    titles: titles.get(r.topicId) ?? [],
    publishedAt: Number(r.publishedAt),
    withdrawn: Number(r.withdrawn) === 1,
  }));
}

/**
 * The latest runs for the Scans tab. The latest one is `retryable` (#453)
 * while no runner holds its lease at `now` and no retry of it is pending.
 */
export async function readDeskScans(database: Database, now: number): Promise<DeskScan[]> {
  const runs = await database.all<{
    slot: string;
    status: DeskScan["status"];
    startedAt: number;
    finishedAt: number | null;
    leaseUntil: number | null;
    retries: number;
    retriedAt: number | null;
    retriedBy: string | null;
    pending: number;
    retryFailed: string | null;
  }>(
    `SELECT slot, status, started_at AS startedAt, finished_at AS finishedAt,
       lease_until AS leaseUntil, retries, retried_at AS retriedAt, retried_by AS retriedBy,
       (retried_at IS NOT NULL AND (finished_at IS NULL OR finished_at < retried_at)) AS pending,
       (SELECT s.step FROM run_steps s WHERE s.slot = runs.slot AND s.status = 'failed'
          AND runs.retried_at IS NOT NULL AND s.finished_at >= runs.retried_at
        ORDER BY s.finished_at DESC LIMIT 1) AS retryFailed
     FROM runs ORDER BY started_at DESC, slot DESC LIMIT ?`,
    DESK_SCANS,
  );
  const out: DeskScan[] = [];
  for (const [i, run] of runs.entries()) {
    const groups = await database.all<{ name: string; ok: number }>(
      `SELECT COALESCE(g.name, r.group_id) AS name, MAX(r.ok) AS ok
       FROM scan_results r LEFT JOIN source_groups g ON g.id = r.group_id
       WHERE r.slot = ? GROUP BY r.group_id ORDER BY name`,
      run.slot,
    );
    const echoes = await database.first<{ n: number }>(
      "SELECT COUNT(*) AS n FROM echoes WHERE first_slot = ?",
      run.slot,
    );
    const written = await database.first<{ n: number }>(
      "SELECT COUNT(*) AS n FROM summaries WHERE slot = ? AND status = 'published'",
      run.slot,
    );
    const models = await database.all<{
      task: string;
      ok: number;
      invalid: number;
      error: number;
      fallbacks: number;
    }>(
      `SELECT task, SUM(outcome = 'ok') AS ok, SUM(outcome = 'invalid') AS invalid,
         SUM(outcome = 'error') AS error, SUM(fallback) AS fallbacks
       FROM model_calls WHERE slot = ? GROUP BY task ORDER BY task`,
      run.slot,
    );
    const summarize = await database.first<{ output: string | null }>(
      "SELECT output FROM run_steps WHERE slot = ? AND step = 'summarize' AND status = 'done'",
      run.slot,
    );
    out.push({
      slot: run.slot,
      status: run.status,
      startedAt: Number(run.startedAt),
      finishedAt: run.finishedAt === null ? null : Number(run.finishedAt),
      retries: Number(run.retries ?? 0),
      retriedAt: run.retriedAt === null ? null : Number(run.retriedAt),
      retriedBy: run.retriedBy,
      retryable:
        i === 0 &&
        (run.leaseUntil === null || Number(run.leaseUntil) < now) &&
        Number(run.pending) !== 1,
      retrying: Number(run.pending) === 1,
      retryFailed: Number(run.pending) === 1 ? null : run.retryFailed,
      groups: groups.length,
      failed: groups.filter((g) => Number(g.ok) !== 1).map((g) => g.name),
      newEchoes: Number(echoes?.n ?? 0),
      summaries: Number(written?.n ?? 0),
      models: models.map((m) => ({
        task: m.task,
        ok: Number(m.ok ?? 0),
        invalid: Number(m.invalid ?? 0),
        error: Number(m.error ?? 0),
        fallbacks: Number(m.fallbacks ?? 0),
      })),
      summarize: summarizeLeft(summarize?.output ?? null),
    });
  }
  return out;
}

/**
 * The counts of the summarize step's lists of wave ids (`SummarizeOutput`).
 * Only the lists' lengths are read; an output that is not JSON reads as none.
 */
function summarizeLeft(output: string | null): DeskScan["summarize"] {
  if (output === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(output);
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== "object") return null;
  const o = parsed as Record<string, unknown>;
  const count = (key: string) => (Array.isArray(o[key]) ? o[key].length : 0);
  return { failed: count("failed"), queued: count("queued"), noChain: count("noChain") };
}
