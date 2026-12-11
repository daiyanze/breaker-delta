/**
 * The sources step (ADR 0021, section 3): the first of a run. It writes the
 * source list (`launch-groups.ts`) into `source_groups`, `source_facts`,
 * `source_texts` and `source_members`, and is the only writer of those
 * tables, of `source_groups.name` and `.layer`, and of which `source_groups`
 * rows exist, with one exception: the pre-1.0 import adds the disabled
 * `pre-1.0` group its fetched links belong to (`legacy-import.ts`, ADR
 * 0029). The list never names it, and nothing here deletes a group.
 *
 * `syncSources` reads the rows, compares them with the list and writes the
 * difference in one batch; with no difference it sends no write at all. Each
 * table's rows go in as one JSON parameter (`json_each`), so no statement
 * binds more than a few values (D1 allows 100). Every insert is an upsert
 * whose update fires only when a value differs, so two calls at once (a first
 * run's step beside first-run setup, #153) both succeed and leave each row
 * once, and a value already right is never rewritten.
 *
 * - A new group's row gets `enabled` true and the list's interval. Those two
 *   columns are the desk's afterwards (#76, #153): never written again here.
 * - `layer` is 1 for `first_hand`, 2 for `relaying`. A row of layer 3 is
 *   written by no one here and touched by nothing here, even if the list
 *   names its id.
 * - A group with `source_facts` that the list does not hold gets
 *   `delisted_at`, once; its rows stay. Back in the list, it is null again.
 *   Nothing is deleted but the text and member rows of a listed group that
 *   the list no longer has.
 * - A group with no `members` in the list has no member rows: its one
 *   member is itself, whose name is `source_groups.name`, so the name has one
 *   owner and a rename writes one row.
 *
 * A write the database refuses fails the step, so the run fails before scan
 * (the owner's answer to ADR 0021's question 2, 2026-12-01). The batch is one
 * transaction: a refused write leaves every table as it was.
 */
import { type Db, sourceFacts, sourceGroups, sourceMembers, sourceTexts } from "@bd/db";
import { sql } from "drizzle-orm";
import type { ListedGroup } from "../sources/launch-groups.ts";
import type { Step } from "./runner.ts";

export interface SourcesOutput {
  /** Groups in the list. */
  listed: number;
  /** Ids of listed groups with at least one row written, in list order. */
  written: string[];
  /** Ids of groups this call found gone from the list. */
  delisted: string[];
}

const layerOf = (g: ListedGroup) => (g.tier === "first_hand" ? 1 : 2);

/** The one writer of the source tables. Needs no run: #153 may call it before the first. */
export async function syncSources(
  db: Db,
  groups: readonly ListedGroup[],
  nowMs: number,
): Promise<SourcesOutput> {
  const [groupRows, factRows, textRows, memberRows] = await Promise.all([
    db
      .select({ id: sourceGroups.id, name: sourceGroups.name, layer: sourceGroups.layer })
      .from(sourceGroups),
    db
      .select({
        id: sourceFacts.groupId,
        category: sourceFacts.category,
        delistedAt: sourceFacts.delistedAt,
      })
      .from(sourceFacts),
    db
      .select({ id: sourceTexts.groupId, lang: sourceTexts.lang, text: sourceTexts.description })
      .from(sourceTexts),
    db
      .select({
        id: sourceMembers.groupId,
        position: sourceMembers.position,
        name: sourceMembers.name,
      })
      .from(sourceMembers),
  ]);
  const rowOf = new Map(groupRows.map((r) => [r.id, r]));
  const factOf = new Map(factRows.map((r) => [r.id, r]));
  const textOf = new Map(textRows.map((r) => [`${r.id}\n${r.lang}`, r.text]));
  const memberOf = new Map(memberRows.map((r) => [`${r.id}\n${r.position}`, r.name]));

  const writtenIds = new Set<string>();
  const groupsUp: { id: string; name: string; layer: number; interval: number }[] = [];
  const factsUp: { id: string; category: string }[] = [];
  const textsUp: { id: string; lang: string; text: string }[] = [];
  const textsDown: { id: string; lang: string }[] = [];
  const membersUp: { id: string; position: number; name: string }[] = [];
  const membersDown: { id: string; position: number }[] = [];

  const listed = groups.filter((g) => rowOf.get(g.id)?.layer !== 3);
  for (const g of listed) {
    const row = rowOf.get(g.id);
    const layer = layerOf(g);
    if (!row || row.name !== g.name || row.layer !== layer) {
      groupsUp.push({ id: g.id, name: g.name, layer, interval: g.minIntervalMinutes });
      writtenIds.add(g.id);
    }
    const fact = factOf.get(g.id);
    if (!fact || fact.category !== g.category || fact.delistedAt !== null) {
      factsUp.push({ id: g.id, category: g.category });
      writtenIds.add(g.id);
    }
    const langs = new Set<string>();
    for (const [lang, text] of Object.entries(g.description)) {
      langs.add(lang);
      if (textOf.get(`${g.id}\n${lang}`) !== text) {
        textsUp.push({ id: g.id, lang, text });
        writtenIds.add(g.id);
      }
    }
    for (const r of textRows) {
      if (r.id === g.id && !langs.has(r.lang)) {
        textsDown.push({ id: g.id, lang: r.lang });
        writtenIds.add(g.id);
      }
    }
    const names = g.members?.map((m) => m.name) ?? [];
    names.forEach((name, position) => {
      if (memberOf.get(`${g.id}\n${position}`) !== name) {
        membersUp.push({ id: g.id, position, name });
        writtenIds.add(g.id);
      }
    });
    for (const r of memberRows) {
      if (r.id === g.id && r.position >= names.length) {
        membersDown.push({ id: g.id, position: r.position });
        writtenIds.add(g.id);
      }
    }
  }
  const inList = new Set(groups.map((g) => g.id));
  const delisted = factRows
    .filter((f) => f.delistedAt === null && !inList.has(f.id))
    .map((f) => f.id);

  const json = (rows: unknown[]) => JSON.stringify(rows);
  const writes = [
    groupsUp.length > 0 &&
      db.run(sql`INSERT INTO source_groups (id, name, layer, enabled, min_interval_minutes)
        SELECT json_extract(value, '$.id'), json_extract(value, '$.name'),
          json_extract(value, '$.layer'), 1, json_extract(value, '$.interval')
        FROM json_each(${json(groupsUp)}) WHERE true
        ON CONFLICT (id) DO UPDATE SET name = excluded.name, layer = excluded.layer
        WHERE source_groups.layer <> 3
          AND (source_groups.name IS NOT excluded.name OR source_groups.layer IS NOT excluded.layer)`),
    factsUp.length > 0 &&
      db.run(sql`INSERT INTO source_facts (group_id, category, delisted_at)
        SELECT json_extract(value, '$.id'), json_extract(value, '$.category'), NULL
        FROM json_each(${json(factsUp)}) WHERE true
        ON CONFLICT (group_id) DO UPDATE SET category = excluded.category, delisted_at = NULL
        WHERE source_facts.category IS NOT excluded.category
          OR source_facts.delisted_at IS NOT NULL`),
    delisted.length > 0 &&
      db.run(sql`UPDATE source_facts SET delisted_at = ${nowMs}
        WHERE delisted_at IS NULL AND group_id IN (SELECT value FROM json_each(${json(delisted)}))`),
    textsUp.length > 0 &&
      db.run(sql`INSERT INTO source_texts (group_id, lang, description)
        SELECT json_extract(value, '$.id'), json_extract(value, '$.lang'),
          json_extract(value, '$.text')
        FROM json_each(${json(textsUp)}) WHERE true
        ON CONFLICT (group_id, lang) DO UPDATE SET description = excluded.description
        WHERE source_texts.description IS NOT excluded.description`),
    textsDown.length > 0 &&
      db.run(sql`DELETE FROM source_texts WHERE EXISTS (
        SELECT 1 FROM json_each(${json(textsDown)})
        WHERE json_extract(value, '$.id') = source_texts.group_id
          AND json_extract(value, '$.lang') = source_texts.lang)`),
    membersUp.length > 0 &&
      db.run(sql`INSERT INTO source_members (group_id, position, name)
        SELECT json_extract(value, '$.id'), json_extract(value, '$.position'),
          json_extract(value, '$.name')
        FROM json_each(${json(membersUp)}) WHERE true
        ON CONFLICT (group_id, position) DO UPDATE SET name = excluded.name
        WHERE source_members.name IS NOT excluded.name`),
    membersDown.length > 0 &&
      db.run(sql`DELETE FROM source_members WHERE EXISTS (
        SELECT 1 FROM json_each(${json(membersDown)})
        WHERE json_extract(value, '$.id') = source_members.group_id
          AND json_extract(value, '$.position') = source_members.position)`),
  ].filter((w) => w !== false);
  const [first, ...rest] = writes;
  if (first) await db.batch([first, ...rest]);

  return {
    listed: groups.length,
    written: listed.filter((g) => writtenIds.has(g.id)).map((g) => g.id),
    delisted,
  };
}

/** Named "sources"; `syncSources` with the run's clock, and nothing else. */
export function sourcesStep(deps: { groups: readonly ListedGroup[] }): Step {
  return {
    name: "sources",
    run: (ctx) => syncSources(ctx.db, deps.groups, ctx.now()),
  };
}
