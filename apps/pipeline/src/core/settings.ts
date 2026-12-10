/**
 * The settings row and its history (ADR 0008, invariant 9). One row,
 * `settings.id = 1`, holds the validated settings JSON. Every change,
 * including the first seed of the defaults, adds a `settings_history` row
 * with the JSON as it is after that change, written in the same batch.
 *
 * Settings are validated by `SettingsSchema` from `@bd/contracts` on the way
 * in and on the way out. A key the schema gained since the row was written
 * reads as its default; a stored value the schema refuses is an error, not
 * a silent fallback to the defaults.
 *
 * A change from the desk (#75) passes who made it: its `desk_audit` row,
 * with the keys it changed, is written in the same batch and under the same
 * guard as the settings row, so a change is never stored unaudited and a
 * refused or lost change is never audited.
 */
import { type Settings, SettingsSchema } from "@bd/contracts";
import { type Db, settings, settingsHistory } from "@bd/db";
import { and, desc, eq, gt, sql } from "drizzle-orm";

const ROW = 1;

export interface StoredSettings {
  settings: Settings;
  /** Epoch ms of the last change (the seed counts as one). */
  updatedAt: number;
}

/** One reason a change was refused. `limit`: the bound a number crossed. */
export interface SettingsIssue {
  path: string;
  code: string;
  message: string;
  limit?: number;
}

/** A change refused because the result is not valid settings. */
export class InvalidSettingsError extends Error {
  constructor(readonly issues: SettingsIssue[]) {
    super(
      `invalid settings: ${issues.map((i) => `${i.path || "(root)"}: ${i.message}`).join("; ")}`,
    );
    this.name = "InvalidSettingsError";
  }
}

/** Another writer changed the settings between this change's read and write. */
export class SettingsConflictError extends Error {
  constructor() {
    super("settings changed while this change was being written; read them again");
    this.name = "SettingsConflictError";
  }
}

/** Every key a change may set; an unknown key is refused, not dropped. */
const ChangeSchema = SettingsSchema.strict();

async function readRow(db: Db) {
  return db
    .select({ json: settings.json, updatedAt: settings.updatedAt })
    .from(settings)
    .where(eq(settings.id, ROW))
    .get();
}

/** One key a change set from one value to another. */
export interface SettingChange {
  key: string;
  from: unknown;
  to: unknown;
}

/** The keys whose values differ between two settings, in the schema's order. */
export function settingChanges(before: Settings, after: Settings): SettingChange[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changes: SettingChange[] = [];
  for (const key of keys) {
    const from = (before as Record<string, unknown>)[key];
    const to = (after as Record<string, unknown>)[key];
    if (JSON.stringify(from) !== JSON.stringify(to)) changes.push({ key, from, to });
  }
  return changes;
}

/** Who made a change, for its `desk_audit` row (#75). */
export interface SettingsEditor {
  id: string;
  method: string;
}

/**
 * Names the settings an editor saw (#75): the SHA-256 of their JSON, in hex.
 * A desk change carries the version its form was rendered from, so a change
 * saved meanwhile by another editor is a conflict, not silently reverted.
 */
export async function settingsVersion(value: Settings): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(value)),
  );
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function parseStored(json: string): Settings {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new Error("stored settings are invalid: not JSON");
  }
  const parsed = SettingsSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(
      `stored settings are invalid: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`,
    );
  }
  return parsed.data;
}

/**
 * The current settings. On a new database, seeds the defaults first, with
 * their history row. Two seeds at once write one row and one history row.
 */
export async function readSettings(db: Db, nowMs: number): Promise<StoredSettings> {
  const loaded = await load(db, nowMs);
  return { settings: loaded.settings, updatedAt: loaded.updatedAt };
}

/**
 * The current settings without writing: the defaults when no row is stored
 * yet. For read-only routes (`/__report`), which must not seed.
 */
export async function peekSettings(db: Db): Promise<Settings> {
  const row = await readRow(db);
  return row ? parseStored(row.json) : SettingsSchema.parse({});
}

/** The settings and the row's JSON as stored, which a change compares against. */
async function load(db: Db, nowMs: number): Promise<StoredSettings & { stored: string }> {
  let row = await readRow(db);
  if (!row) {
    const json = JSON.stringify(SettingsSchema.parse({}));
    // The history row is guarded on the settings row being absent, and goes
    // first: the batch is one transaction, so only one seed writes either.
    await db.batch([
      db.run(sql`INSERT INTO settings_history (json, changed_at)
        SELECT ${json}, ${nowMs} WHERE NOT EXISTS (SELECT 1 FROM settings WHERE id = ${ROW})`),
      db
        .insert(settings)
        .values({ id: ROW, json, updatedAt: nowMs })
        .onConflictDoNothing({ target: settings.id }),
    ]);
    row = await readRow(db);
    if (!row) throw new Error("settings row missing after seeding");
  }
  return { settings: parseStored(row.json), updatedAt: row.updatedAt, stored: row.json };
}

/**
 * Apply `patch` over the current settings. The result is validated as a
 * whole; an invalid result or an unknown key throws `InvalidSettingsError`
 * and writes nothing. A patch that changes nothing writes nothing.
 *
 * `editor` adds the change's audit row. `version`, when given, is the
 * `settingsVersion` the change was made against: if the settings are no
 * longer those, it throws `SettingsConflictError` and writes nothing.
 */
export async function changeSettings(
  db: Db,
  nowMs: number,
  patch: Record<string, unknown>,
  options: { editor?: SettingsEditor; version?: string } = {},
): Promise<StoredSettings & { changes: SettingChange[] }> {
  const editor = options.editor ?? null;
  if (typeof patch !== "object" || patch === null || Array.isArray(patch)) {
    throw new InvalidSettingsError([
      { path: "", code: "invalid_type", message: "expected an object" },
    ]);
  }
  const current = await load(db, nowMs);
  // The batch below only applies while the row holds what `load` read, so a
  // change landing after this comparison is still caught there.
  if (
    options.version !== undefined &&
    options.version !== (await settingsVersion(current.settings))
  ) {
    throw new SettingsConflictError();
  }
  const parsed = ChangeSchema.safeParse({ ...current.settings, ...patch });
  if (!parsed.success) {
    throw new InvalidSettingsError(
      parsed.error.issues.flatMap((i): SettingsIssue[] => {
        if (i.code === "unrecognized_keys") {
          return [{ path: "", code: "unknown_key", message: i.message }];
        }
        const bound = i.code === "too_small" ? i.minimum : i.code === "too_big" ? i.maximum : null;
        const issue: SettingsIssue = { path: i.path.join("."), code: i.code, message: i.message };
        if (typeof bound === "number" || typeof bound === "bigint") issue.limit = Number(bound);
        return [issue];
      }),
    );
  }
  const before = current.stored;
  const after = JSON.stringify(parsed.data);
  if (after === JSON.stringify(current.settings)) {
    return { settings: current.settings, updatedAt: current.updatedAt, changes: [] };
  }
  const changes = settingChanges(current.settings, parsed.data);

  const last = await db
    .select({ id: settingsHistory.id })
    .from(settingsHistory)
    .orderBy(desc(settingsHistory.id))
    .limit(1)
    .get();
  // Both statements only apply while the row still holds what was read, so
  // two changes at once cannot lose one or leave history without a change.
  const unchanged = sql`EXISTS (SELECT 1 FROM settings WHERE id = ${ROW} AND json = ${before})`;
  const audit =
    editor === null
      ? []
      : [
          db.run(sql`INSERT INTO desk_audit (editor, method, action, detail, at)
            SELECT ${editor.id}, ${editor.method}, 'settings_changed',
              ${JSON.stringify({ keys: changes.map((c) => c.key) })},
              ${nowMs}
            WHERE ${unchanged}`),
        ];
  // The settings row is updated last, so both inserts still see it as read.
  await db.batch([
    db.run(sql`INSERT INTO settings_history (json, changed_at)
      SELECT ${after}, ${nowMs} WHERE ${unchanged}`),
    ...audit,
    db
      .update(settings)
      .set({ json: after, updatedAt: nowMs })
      .where(sql`${settings.id} = ${ROW} AND ${settings.json} = ${before}`),
  ]);
  // Whether this batch applied shows in its history row, not in the settings
  // row: another change may already have replaced that one.
  const written = await db
    .select({ id: settingsHistory.id })
    .from(settingsHistory)
    .where(
      and(
        gt(settingsHistory.id, last?.id ?? 0),
        eq(settingsHistory.json, after),
        eq(settingsHistory.changedAt, nowMs),
      ),
    )
    .get();
  if (!written) throw new SettingsConflictError();
  return { settings: parsed.data, updatedAt: nowMs, changes };
}
