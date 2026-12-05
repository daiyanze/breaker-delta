/**
 * The desk's Settings tab (#75): the settings now and their change history,
 * read from `settings` and `settings_history`, and a change through
 * `changeSettings`, audited in its batch. Every step reads the settings
 * when it runs (`readSettings`), so a saved change takes effect from the
 * next run; the run in progress keeps the values its steps already read.
 *
 * History rows hold the whole settings JSON after each change; the tab shows
 * what each one changed against the row before it. The first row, the seed
 * of the defaults, changed nothing an editor set and is not listed. Each row
 * is read through `SettingsSchema`, so a key the schema gained since then
 * reads as its default and does not show as a change. A row the schema now
 * refuses is compared as stored.
 */
import { type DeskSettings, type Settings, SettingsSchema } from "@bd/contracts";
import { type Db, settings, settingsHistory } from "@bd/db";
import type { DeskEditor, DeskSettingsResult } from "@bd/ports";
import { asc, eq } from "drizzle-orm";
import {
  changeSettings,
  InvalidSettingsError,
  parseStored,
  SettingsConflictError,
  settingChanges,
  settingsVersion,
} from "./settings.ts";

const iso = (ms: number) => new Date(ms).toISOString();

function readHistoryJson(json: string): Settings {
  try {
    return parseStored(json);
  } catch {
    try {
      return JSON.parse(json) as Settings;
    } catch {
      return {} as Settings;
    }
  }
}

/** The view, with the version a change from it must name. */
export async function readDeskSettings(db: Db): Promise<DeskSettings & { version: string }> {
  const row = await db
    .select({ json: settings.json, updatedAt: settings.updatedAt })
    .from(settings)
    .where(eq(settings.id, 1))
    .get();
  const rows = await db
    .select({ json: settingsHistory.json, changedAt: settingsHistory.changedAt })
    .from(settingsHistory)
    .orderBy(asc(settingsHistory.id))
    .all();
  const history: DeskSettings["history"] = [];
  let before: Settings | null = null;
  for (const r of rows) {
    const after = readHistoryJson(r.json);
    if (before !== null) {
      const changes = settingChanges(before, after);
      if (changes.length > 0) history.push({ changedAt: iso(r.changedAt), changes });
    }
    before = after;
  }
  history.reverse();
  const current = row ? parseStored(row.json) : SettingsSchema.parse({});
  return {
    current,
    updatedAt: row ? iso(row.updatedAt) : null,
    history,
    version: await settingsVersion(current),
  };
}

export async function changeDeskSettings(
  db: Db,
  nowMs: number,
  editor: DeskEditor,
  patch: Record<string, unknown>,
  version: string,
): Promise<DeskSettingsResult> {
  try {
    const { changes } = await changeSettings(db, nowMs, patch, { editor, version });
    return changes.length === 0 ? { kind: "unchanged" } : { kind: "saved", changes };
  } catch (error) {
    if (error instanceof InvalidSettingsError) {
      return {
        kind: "invalid",
        issues: error.issues.map(({ path, ...rest }) => ({ key: path, ...rest })),
      };
    }
    if (error instanceof SettingsConflictError) return { kind: "conflict" };
    throw error;
  }
}
