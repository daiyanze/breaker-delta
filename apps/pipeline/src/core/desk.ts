/**
 * The desk's actions (#74, ADR 0010, 0011): the site signs editors in and
 * shows the desk, but every write a desk action makes happens here, over
 * the service binding (`DeskEntrypoint`) or in process locally. Each action
 * writes its row in `desk_audit` in the same call, so none goes unaudited.
 *
 * Password sign-in keeps no state of its own: it reads its failures back
 * from the audit log. `deskSignInTries` failures within
 * `deskSignInPauseMinutes`, counted since the last success or pause, pause
 * sign-in for `deskSignInPauseMinutes` (ADR 0011 gives the defaults, 5 and
 * 15; invariant 9 puts them in settings).
 *
 * A source group's switch and minimum interval (#76) are the desk's columns
 * of `source_groups` (ADR 0021, section 2): this changes them by UPDATE
 * only, in the same batch as its audit row, and never adds a group; the
 * sources step (`syncSources`, #325) adds rows. The next run's scan reads
 * them (`scan.ts`).
 *
 * Topic corrections (#77: merge, split, rename, reassign) are
 * `topic-corrections.ts`; each audits itself in the batch that makes it.
 *
 * The Verdicts tab (#80) is `desk-verdicts.ts`: every ruling adds a verdict
 * row, never edits one (ADR 0013).
 *
 * Every other desk write a page can show (`PAGE_WRITES`: settings, source
 * groups, topic corrections, verdict rulings, setup's choices) purges the
 * site's pages after it too, whatever it answered (ADR 0027): the shared
 * cache on Cloudflare keeps a page for `siteSharedCacheSeconds`, so without
 * a purge a change would wait that long to show. A purge that fails is
 * dropped; the pages then age out.
 *
 * Withdrawing and correcting a summary (#78) is `summary-corrections.ts`:
 * each adds a `corrections` row, then purges the site's cached pages
 * through `site` (the publish step's `SiteCache`; `NO_SITE` where none).
 *
 * The tabs' reads (#140: source groups, topics, summaries, runs) are
 * `desk-reads.ts`; they write nothing.
 *
 * Retrying the latest slot (#453) is `desk-retry.ts`; `retry` gives it a
 * way to start the run.
 *
 * Deleting topics that were never summarized (#460) is `desk-delete.ts`;
 * a topic found by `findTopics` says whether it may be deleted.
 *
 * First-run setup (#153) is `setup.ts`; `setup` gives it the adapter's key
 * store, a way to start a run, and the local model if there is one.
 *
 * Each attempt is written before it is judged, in one statement that reads
 * only the rows before it (smaller `id`): SQLite and D1 run one statement
 * at a time, so attempts sent at once are judged one after another, and at
 * most `deskSignInTries` of them are evaluated per pause window.
 */
import { type Db, deskAudit, drizzleOver, sourceGroups } from "@bd/db";
import type {
  Clock,
  Database,
  DeskActions,
  DeskEditor,
  DeskSignInAttempt,
  DeskSignInResult,
  SiteCache,
  SourceGroupChange,
  SourceGroupResult,
} from "@bd/ports";
import { eq, sql } from "drizzle-orm";
import { createDeskDelete, findDeletable } from "./desk-delete.ts";
import {
  findDeskTopics,
  readDeskScans,
  readDeskSummaries,
  readSourceGroups,
} from "./desk-reads.ts";
import { NO_RETRY, type RetryPorts, retryDeskSlot } from "./desk-retry.ts";
import { changeDeskSettings, readDeskSettings } from "./desk-settings.ts";
import { readDeskVerdicts, ruleDeskVerdict } from "./desk-verdicts.ts";
import { peekSettings } from "./settings.ts";
import { createSetup, NO_SETUP, type SetupPorts } from "./setup.ts";
import { createSummaryCorrections } from "./summary-corrections.ts";
import { createTopicCorrections } from "./topic-corrections.ts";

/** No site bound (tests, previews): nothing is cached, so nothing is dropped. */
const NO_SITE: SiteCache = { purge: async () => ({ purged: 0 }) };

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

async function audit(
  db: Db,
  editor: DeskEditor,
  action: string,
  at: number,
  detail: Record<string, unknown> | null = null,
): Promise<void> {
  await db.insert(deskAudit).values({
    editor: editor.id,
    method: editor.method,
    action,
    detail: detail === null ? null : JSON.stringify(detail),
    at,
  });
}

/** The id of the last password success or pause matching `where`, or 0. */
const lastReset = (where: string) => `(SELECT COALESCE(MAX(id), 0) FROM desk_audit
  WHERE method = 'password' AND action IN ('sign_in', 'sign_in_paused') AND ${where})`;

/**
 * Writes the attempt and judges it in one statement, from the rows already
 * there: refused while a pause is in force, or once ?4 failures since the
 * last success or pause fall within the window (?5 ms) even if the pause row
 * is not written yet. Params: ?1 editor, ?2 matched (0/1), ?3 now, ?4 tries,
 * ?5 window ms.
 */
const ATTEMPT = `INSERT INTO desk_audit (editor, method, action, detail, at)
SELECT ?1, 'password',
  CASE WHEN b.blocked THEN 'sign_in_refused' WHEN ?2 = 1 THEN 'sign_in' ELSE 'sign_in_failed' END,
  CASE WHEN b.blocked THEN json_object('until', b.until) ELSE NULL END,
  ?3
FROM (
  SELECT p.until IS NOT NULL OR f.n >= ?4 AS blocked, COALESCE(p.until, ?3 + ?5) AS until
  FROM
    (SELECT MAX(json_extract(detail, '$.until')) AS until FROM desk_audit
      WHERE method = 'password' AND action = 'sign_in_paused'
        AND json_extract(detail, '$.until') > ?3) AS p,
    (SELECT COUNT(*) AS n FROM desk_audit
      WHERE method = 'password' AND action = 'sign_in_failed' AND at > ?3 - ?5
        AND id > ${lastReset("1 = 1")}) AS f
) AS b
RETURNING id, action, detail`;

/**
 * Failures up to and including attempt ?3, since the last success or pause
 * before it, in the window. Params: ?1 now, ?2 window ms, ?3 the attempt's id.
 */
const FAILURES = `SELECT COUNT(*) AS n FROM desk_audit
WHERE method = 'password' AND action = 'sign_in_failed' AND at > ?1 - ?2
  AND id <= ?3 AND id > ${lastReset("id < ?3")}`;

/** The latest pause still in force at ?1, or null. A read: it writes nothing. */
const PAUSED_UNTIL = `SELECT MAX(json_extract(detail, '$.until')) AS until FROM desk_audit
WHERE method = 'password' AND action = 'sign_in_paused' AND json_extract(detail, '$.until') > ?1`;

/**
 * The desk writes a page can show, which purge the site's pages after them
 * (ADR 0027). Withdrawing or correcting a summary and deleting topics purge
 * on their own; mail purges after a delivery change (`mail/desk.ts`); a
 * retried slot is a run, whose publish steps purge.
 */
export const PAGE_WRITES = [
  "setSourceGroup",
  "changeSettings",
  "mergeTopics",
  "splitTopic",
  "renameTopic",
  "reassignEcho",
  "setTopicImage",
  "ruleVerdict",
  "setupName",
  "setupSummaries",
  "useDefaultChains",
  "setupSources",
] as const satisfies readonly (keyof DeskActions)[];

/** `actions` with each of `PAGE_WRITES` followed by a purge of every page. */
function purgingAfterWrites(
  actions: DeskActions,
  site: SiteCache,
  slot: () => string,
): DeskActions {
  const out: Record<string, unknown> = { ...actions };
  for (const name of PAGE_WRITES) {
    const write = actions[name] as (...args: unknown[]) => Promise<unknown>;
    out[name] = async (...args: unknown[]) => {
      try {
        return await write(...args);
      } finally {
        await site.purge({ slot: slot(), topicIds: [] }).catch(() => undefined);
      }
    };
  }
  return out as unknown as DeskActions;
}

export function createDeskActions(
  database: Database,
  clock: Clock,
  site: SiteCache = NO_SITE,
  setup: SetupPorts = NO_SETUP,
  retry: RetryPorts = NO_RETRY,
): DeskActions {
  const db = drizzleOver(database);
  const actions: DeskActions = {
    async signIn(attempt: DeskSignInAttempt): Promise<DeskSignInResult> {
      const now = clock.now();
      const settings = await peekSettings(db);
      const tries = settings.deskSignInTries;
      const window = settings.deskSignInPauseMinutes * MINUTE;
      const row = await database.first<{ id: number; action: string; detail: string | null }>(
        ATTEMPT,
        attempt.editor.id,
        attempt.matched ? 1 : 0,
        now,
        tries,
        window,
      );
      if (row === null) throw new Error("desk sign-in attempt was not recorded");
      if (row.action === "sign_in") {
        return { kind: "ok", sessionUntil: now + settings.deskSessionHours * HOUR };
      }
      if (row.action === "sign_in_refused") {
        const until = Number((JSON.parse(row.detail ?? "{}") as { until?: unknown }).until);
        return { kind: "paused", until };
      }
      const counted = await database.first<{ n: number }>(FAILURES, now, window, row.id);
      const failures = Number(counted?.n ?? 0);
      if (failures >= tries) {
        const until = now + window;
        await audit(db, attempt.editor, "sign_in_paused", now, { until });
        return { kind: "paused", until };
      }
      return { kind: "wrong", triesLeft: tries - failures };
    },
    async signOut(editor: DeskEditor): Promise<void> {
      await audit(db, editor, "sign_out", clock.now());
    },
    async pausedUntil(): Promise<number | null> {
      const row = await database.first<{ until: number | null }>(PAUSED_UNTIL, clock.now());
      return row?.until === null || row?.until === undefined ? null : Number(row.until);
    },
    async setSourceGroup(
      editor: DeskEditor,
      change: SourceGroupChange,
    ): Promise<SourceGroupResult> {
      const set: { enabled?: boolean; minIntervalMinutes?: number } = {};
      if (change.enabled !== undefined) {
        if (typeof change.enabled !== "boolean") return { kind: "invalid" };
        set.enabled = change.enabled;
      }
      if (change.minIntervalMinutes !== undefined) {
        const minutes = change.minIntervalMinutes;
        if (!Number.isSafeInteger(minutes) || minutes < 0) return { kind: "invalid" };
        set.minIntervalMinutes = minutes;
      }
      if (Object.keys(set).length === 0 || typeof change.groupId !== "string") {
        return { kind: "invalid" };
      }
      const where = eq(sourceGroups.id, change.groupId);
      const detail = JSON.stringify({ groupId: change.groupId, ...set });
      // One transaction: the change and its audit row are written together,
      // and the audit row only when the group exists (it reads the same row).
      await db.batch([
        db.update(sourceGroups).set(set).where(where),
        db.run(sql`INSERT INTO desk_audit (editor, method, action, detail, at)
          SELECT ${editor.id}, ${editor.method}, 'source_group', ${detail}, ${clock.now()}
          FROM source_groups WHERE id = ${change.groupId}`),
      ]);
      const row = await db
        .select({
          enabled: sourceGroups.enabled,
          minIntervalMinutes: sourceGroups.minIntervalMinutes,
        })
        .from(sourceGroups)
        .where(where)
        .get();
      if (!row) return { kind: "unknown" };
      return { kind: "ok", enabled: row.enabled, minIntervalMinutes: row.minIntervalMinutes };
    },
    settings: () => readDeskSettings(db),
    changeSettings: (editor, patch, version) =>
      changeDeskSettings(db, clock.now(), editor, patch, version),
    ...createTopicCorrections(db, clock),
    verdicts: () => readDeskVerdicts(db),
    ruleVerdict: (editor, ruling) => ruleDeskVerdict(db, clock.now(), editor, ruling),
    ...createSummaryCorrections(db, clock, site),
    sourceGroups: () => readSourceGroups(database),
    async findTopics(query) {
      const found = await findDeskTopics(database, query);
      if (found.length === 0) return [];
      const { topics } = await findDeletable(
        db,
        clock.now(),
        { topicIds: found.map((t) => t.id) },
        found.length,
      );
      const ok = new Set(topics.map((t) => t.id));
      return found.map((t) => ({ ...t, deletable: ok.has(t.id) }));
    },
    summaries: () => readDeskSummaries(database),
    scans: () => readDeskScans(database, clock.now()),
    retrySlot: (editor, slot) => retryDeskSlot(database, db, clock.now(), editor, slot, retry),
    ...createSetup(database, db, clock, setup),
    ...createDeskDelete(db, clock, site),
  };
  return purgingAfterWrites(actions, site, () => `desk ${new Date(clock.now()).toISOString()}`);
}
