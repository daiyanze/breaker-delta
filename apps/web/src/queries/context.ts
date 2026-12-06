/**
 * What every query of the layer shares (#57): a database it can only read,
 * the site's clock and settings, the board, the latest finished run, and the
 * source list as the pipeline stored it (ADR 0021, section 4).
 */
import {
  type Language,
  LanguageSchema,
  type LocalizedText,
  type Settings,
  SettingsSchema,
  SourceCategorySchema,
  type SourceGroup,
} from "@bd/contracts";
import { type Db, drizzleOver, runSteps, runs, settings } from "@bd/db";
import type { Clock, Database } from "@bd/ports";
import { and, desc, eq, max, type SQL, sql } from "drizzle-orm";

/**
 * A source group's own facts: the part of a `SourceGroup` that no run
 * measures, as `syncSources` (`apps/pipeline/src/core/sources.ts`) wrote it.
 * `description` holds every stored text in a language the contracts know;
 * a query picks the site's.
 */
export type SourceFacts = Pick<
  SourceGroup,
  "id" | "name" | "description" | "role" | "category" | "members"
> & {
  memberNames: readonly string[];
  /** False once a run found the group gone from the source list (`delisted_at`). */
  listed: boolean;
  /** The desk's switch (`source_groups.enabled`). */
  enabled: boolean;
};

/**
 * A row of `source_groups`. Its facts are null for layer 3 and until
 * `syncSources` has written them: such a row is no source, only a name.
 */
export interface SourceRow {
  id: string;
  name: string;
  facts: SourceFacts | null;
}

/** What the layer is made of: no fact of the site but whether a writer outside settings exists. */
export interface QueryDeps {
  db: Database;
  clock: Clock;
  /** Summaries are written by a model settings do not name (`MODEL_DRIVER`, local mode). */
  writerOutsideSettings: boolean;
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
  /** Summaries are written by a model settings do not name (`MODEL_DRIVER`, local mode). */
  writerOutsideSettings: boolean;
  settings(): Promise<Settings>;
  /**
   * Whether this site writes summaries (#90): a model outside settings, or
   * the last summarize step that finished had a model (its output is not
   * `skipped`). Before any summarize step, whether settings name a
   * summarize chain. Settings alone cannot say it: the site never sees the
   * provider keys, and a chain whose providers all lack theirs is skipped
   * like an empty one once ADR 0023 (#393) lands.
   */
  summaryWriter(): Promise<boolean>;
  /**
   * The board: the slot of the latest run that finished (`done`); null
   * before the first. Every query reads rows of this slot and earlier ones,
   * so nothing a run is still writing, or wrote before it failed, shows
   * ahead of the next finished run. Corrections, withdrawals and verdicts
   * are the desk's, not a run's, and count as soon as they are stored.
   *
   * The exception is the source list (`sources()`, ADR 0021 section 4). It
   * has no slot: what a run's first step wrote shows at once, though that
   * run is still going or failed later. It is the list, not a measurement,
   * as settings are. A group new in such a run is `not_scanned` until a
   * finished run has scanned it; its counts, and every other group's counts
   * and state, stay those of the board. A group's name is a name, not a
   * run's: a renamed group's `groupName` changes at once wherever an echo
   * shows it, in the last edition and in past ones (finished editions
   * included), in `echoes()` and in clippings. Nothing else in an edition
   * changes. A group out of the list keeps its name on its echoes.
   */
  board(): Promise<string | null>;
  /**
   * Every row of `source_groups` with its facts, by layer, then id: one
   * SELECT over `source_groups`, `source_facts`, `source_texts` and
   * `source_members`, read once per request and kept. One statement sees one
   * state, so no request mixes two lists while a run commits a new one.
   */
  sources(): Promise<readonly SourceRow[]>;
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

/**
 * Whether the last finished summarize step had a model: true or false from
 * its output's `skipped`, or null when no summarize step has finished.
 */
async function lastSummarizeHadModel(db: ReadDb): Promise<boolean | null> {
  const row = await db
    .select({ output: runSteps.output })
    .from(runSteps)
    .where(and(eq(runSteps.step, "summarize"), eq(runSteps.status, "done")))
    .orderBy(desc(runSteps.slot))
    .limit(1)
    .get();
  if (row === undefined) return null;
  try {
    const output = JSON.parse(row.output ?? "null") as { skipped?: unknown } | null;
    return output?.skipped !== true;
  } catch {
    return true;
  }
}

/** `layer` is the role: 1 discovery, 2 spread (ADR 0021). Layer 3 is no source. */
const ROLE_OF_LAYER: Readonly<Record<number, SourceGroup["role"]>> = {
  1: "first_hand",
  2: "relaying",
};

const KNOWN: readonly string[] = LanguageSchema.options;

async function readSources(db: ReadDb): Promise<SourceRow[]> {
  type Row = [string, string, number, number, string | null, number | null, string, string];
  // Texts and member names each in a subquery of their own, so the join has
  // one row a group; member names in the list's order.
  const rows = await db.values<Row>(sql`
    SELECT g.id, g.name, g.layer, g.enabled, f.category, f.delisted_at,
      (SELECT json_group_array(json_array(t.lang, t.description)) FROM source_texts t
        WHERE t.group_id = g.id),
      (SELECT json_group_array(m.name) FROM (SELECT name FROM source_members
        WHERE group_id = g.id ORDER BY position) m)
    FROM source_groups g LEFT JOIN source_facts f ON f.group_id = g.id
    ORDER BY g.layer, g.id`);
  return rows.map(([id, name, layer, enabled, category, delistedAt, texts, members]) => {
    const role = ROLE_OF_LAYER[Number(layer)];
    const known = SourceCategorySchema.safeParse(category);
    if (role === undefined || !known.success) return { id, name, facts: null };
    const description = (JSON.parse(texts) as [string, string][])
      .filter(([lang, text]) => KNOWN.includes(lang) && text !== "")
      .sort(([a], [b]) => KNOWN.indexOf(a) - KNOWN.indexOf(b))
      .map(([lang, text]) => ({ lang: lang as Language, text }));
    const stored = JSON.parse(members) as string[];
    // A group the list gives no members has no member rows (#325): its one
    // member is itself, under its own name.
    const memberNames = stored.length > 0 ? stored : [name];
    const facts: SourceFacts = {
      id,
      name,
      description,
      role,
      category: known.data,
      members: memberNames.length,
      memberNames,
      listed: delistedAt === null,
      enabled: Boolean(enabled),
    };
    return { id, name, facts };
  });
}

/** A context for one request: the settings, the board and the sources are read once and kept. */
export function queryContext(deps: QueryDeps): QueryContext {
  const db: ReadDb = drizzleOver(readOnly(deps.db));
  let stored: Promise<Settings> | undefined;
  let board: Promise<string | null> | undefined;
  let sources: Promise<readonly SourceRow[]> | undefined;
  let writer: Promise<boolean> | undefined;
  const context: QueryContext = {
    db,
    now: deps.clock.now(),
    writerOutsideSettings: deps.writerOutsideSettings,
    settings() {
      stored ??= readSettings(db);
      return stored;
    },
    board() {
      board ??= latestDone(db);
      return board;
    },
    sources() {
      sources ??= readSources(db);
      return sources;
    },
    summaryWriter() {
      writer ??= deps.writerOutsideSettings
        ? Promise.resolve(true)
        : lastSummarizeHadModel(db).then(
            async (had) => had ?? (await context.settings()).summarizeProviders.length > 0,
          );
      return writer;
    },
  };
  return context;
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
