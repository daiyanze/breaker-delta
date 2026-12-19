/** @jsxImportSource preact */
/**
 * The latest front page's categories block (owner, 2026-12-20;
 * `Categories` in `@bd/ui`): the edition's waves grouped by the category
 * each topic was given when it was made (#655, `RankRow.category`).
 * Nothing is decided here: a category's waves keep the ranking's order,
 * and the categories are in the order of their tallest wave. A wave with
 * no category is in no group; with no category on any wave there is no
 * block.
 */
import type { Edition, Language, RankRow, SiteMeta } from "@bd/contracts";
import { Categories } from "@bd/ui/patterns";
import type { VNode } from "preact";
import type { StringKey, Translate } from "../strings/index.ts";
import { dayIn, shortTitle } from "./front.tsx";

/** The names of the categories the settings offer by default (`topicCategories`). */
const NAMES: Readonly<Record<string, StringKey>> = {
  models: "category.models",
  agents: "category.agents",
  "developer-tools": "category.developer-tools",
  "open-source": "category.open-source",
  research: "category.research",
  "infrastructure-chips": "category.infrastructure-chips",
  security: "category.security",
  "policy-business": "category.policy-business",
};

/** A category's name: the page's string for a default key, else the owner's key as words. */
export function categoryName(key: string, t: Translate): string {
  const name = NAMES[key];
  // None of these strings takes a value.
  return name === undefined ? key.replaceAll("-", " ") : (t as (k: StringKey) => string)(name);
}

/** The edition's waves by category, in the ranking's order; categories by their first wave. */
export function byCategory(ranking: readonly RankRow[]): Map<string, RankRow[]> {
  const groups = new Map<string, RankRow[]>();
  for (const row of ranking) {
    if (row.category === null) continue;
    groups.set(row.category, [...(groups.get(row.category) ?? []), row]);
  }
  return groups;
}

export function categories(
  edition: Edition,
  meta: SiteMeta,
  lang: Language,
  t: Translate,
  href: (row: RankRow) => string,
): VNode | null {
  const groups = byCategory(edition.ranking);
  if (groups.size === 0) return null;
  const today = dayIn(edition.startsAt, meta.timeZone);
  return (
    <Categories
      title={t("categories.title")}
      note={t(groups.size === 1 ? "categories.note.one" : "categories.note", {
        count: groups.size,
      })}
      categories={[...groups].map(([key, rows]) => ({
        key,
        name: categoryName(key, t),
        count: t(rows.length === 1 ? "categories.count.one" : "categories.count", {
          count: rows.length,
        }),
        waves: rows.map((row) => ({
          href: href(row),
          title: shortTitle(row, lang),
          height: row.height,
          isNew: dayIn(row.formedAt, meta.timeZone) === today,
        })),
      }))}
    />
  );
}
