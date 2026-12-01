/**
 * What every query of the layer shares (#57): a database it can only read,
 * the site's clock and settings, and the board, the latest finished run.
 */
import {
  type Language,
  LanguageSchema,
  type LocalizedText,
  type Settings,
  SettingsSchema,
  type SiteMeta,
  type SourceGroup,
} from "@bd/contracts";
import { type Db, drizzleOver, runs, settings } from "@bd/db";
import type { Clock, Database } from "@bd/ports";
import { eq, max, type SQL, sql } from "drizzle-orm";

/** A source group's own facts: the part of a `SourceGroup` that no run measures. */
export type SourceFacts = Pick<
  SourceGroup,
  "id" | "name" | "description" | "role" | "category" | "members"
> & { memberNames: readonly string[] };

/**
 * What the read contracts need and the content database does not hold. All
 * of it is required: nothing here has a default, so no value is made up in
 * a query (invariant 9). Where each should live is the owner's to decide.
 */
export interface SiteFacts {
  siteName: string;
  mail: SiteMeta["mail"];
  analytics: SiteMeta["analytics"];
  /** Summaries are written by a model settings do not name (`MODEL_DRIVER`, local mode). */
  writerOutsideSettings: boolean;
  /** The source list. The `source_groups` table has no column for most of it, and nothing writes it. */
  sources: readonly SourceFacts[];
  limits: {
    /** Runs in a ranking row's `trend`. */
    trendRuns: number;
    /** Waves in a topic's `related`. */
    relatedWaves: number;
    /** Echoes in an edition's classifieds. */
    classifieds: number;
    /** Scans in a source's detail. */
    recentScans: number;
    /** Scans missed in a row from which a source is failing; with fewer it is late. */
    failingAfterMissed: number;
    /** Days around an edition in which a test coming due, or a verdict confirmed, has a stub. */
    stubDays: number;
    /** Days past its due date from which a test with no confirmed verdict is overdue. */
    overdueGraceDays: number;
  };
}

/**
 * The only parts of drizzle this layer uses. `values` takes any SQL text, so
 * what keeps it from writing is the port under it (`readOnly`).
 */
export type ReadDb = Pick<Db, "select" | "values">;

export interface QueryContext {
  db: ReadDb;
  /** Epoch ms, read once. */
  now: number;
  site: SiteFacts;
  settings(): Promise<Settings>;
  /**
   * The board: the slot of the latest run that finished (`done`); null
   * before the first. Every query reads rows of this slot and earlier ones,
   * so nothing a run is still writing, or wrote before it failed, shows
   * ahead of the next finished run. Corrections, withdrawals and verdicts
   * are the desk's, not a run's, and count as soon as they are stored.
   */
  board(): Promise<string | null>;
}

/**
 * One SELECT and nothing else: it starts with `SELECT` (no `WITH`, which can
 * lead into a write, and no comment before it) and holds no `;`, so no
 * second statement. Values are bound, so a `;` is never part of one.
 */
const isSelect = (text: string) => /^\s*select\b/i.test(text) && !text.includes(";");

/** The port without its writes: anything but one SELECT is refused before it reaches `db`. */
export function readOnly(db: Database): Database {
  const refuse = async (): Promise<never> => {
    throw new Error("the site only reads the content database (invariant 7)");
  };
  return {
    all: (text, ...params) => (isSelect(text) ? db.all(text, ...params) : refuse()),
    values: (text, ...params) => (isSelect(text) ? db.values(text, ...params) : refuse()),
    first: (text, ...params) => (isSelect(text) ? db.first(text, ...params) : refuse()),
    run: refuse,
    batch: refuse,
  };
}

const ROW = 1;

/** The stored settings; the defaults when none is stored. Never seeds them. */
async function readSettings(db: ReadDb): Promise<Settings> {
  const row = await db
    .select({ json: settings.json })
    .from(settings)
    .where(eq(settings.id, ROW))
    .get();
  return SettingsSchema.parse(row === undefined ? {} : JSON.parse(row.json));
}

async function latestDone(db: ReadDb): Promise<string | null> {
  // max, not ORDER BY with a limit: SQLite then walks the key from its end.
  const row = await db
    .select({ slot: max(runs.slot) })
    .from(runs)
    .where(eq(runs.status, "done"))
    .get();
  return row?.slot ?? null;
}

/** A context for one request: the settings and the board are read once and kept. */
export function queryContext(deps: { db: Database; clock: Clock; site: SiteFacts }): QueryContext {
  const db: ReadDb = drizzleOver(readOnly(deps.db));
  let stored: Promise<Settings> | undefined;
  let board: Promise<string | null> | undefined;
  return {
    db,
    now: deps.clock.now(),
    site: deps.site,
    settings() {
      stored ??= readSettings(db);
      return stored;
    },
    board() {
      board ??= latestDone(db);
      return board;
    },
  };
}

/** `IN` operand for a list of values as one parameter: D1 binds at most 100 per statement. */
export const among = (values: readonly string[]): SQL =>
  sql`(SELECT value FROM json_each(${JSON.stringify(values)}))`;

/** The texts in the site's languages, in the settings' order. */
export function inSite<T extends { lang: string }>(
  texts: readonly T[],
  languages: readonly Language[],
): (T & { lang: Language })[] {
  return languages.flatMap((lang) =>
    texts.filter((t) => t.lang === lang).map((t) => ({ ...t, lang })),
  );
}

/**
 * A stored note in the site's languages. One that is in none of them is
 * shown in the languages it has, and `fallback` stands in for one with no
 * text at all: a correction or a withdrawal is never dropped for its words.
 */
export function noteIn(
  texts: readonly { lang: string; text: string }[],
  languages: readonly Language[],
  fallback: LocalizedText[],
): LocalizedText[] {
  for (const list of [languages, LanguageSchema.options]) {
    const found = inSite(texts, list);
    if (found.length > 0) return found.map(({ lang, text }) => ({ lang, text }));
  }
  return fallback;
}

export const DAY_MS = 86_400_000;
