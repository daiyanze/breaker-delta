/** @jsxImportSource preact */
/**
 * The front page's "Just changed" (front page redesign, 2026-12;
 * `LatestChanges` of `@bd/ui`): under the newspaper box in the right rail,
 * the newest `latestChangesShown` changes, read with the Changes page's
 * own query and worded as its rows are, and the link to that page. Null
 * with nothing to list, and with the setting at 0, when nothing is read.
 */
import type { Language, ReadQueries, SiteMeta } from "@bd/contracts";
import { LatestChanges } from "@bd/ui/patterns";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import type { Translate } from "../strings/index.ts";
import { CHANGES_PATH, changeRow } from "./changes.tsx";

export async function latestChanges(
  meta: SiteMeta,
  lang: Language,
  t: Translate,
  queries: Pick<ReadQueries, "changes">,
): Promise<VNode | null> {
  const shown = meta.latestChangesShown;
  if (shown === 0) return null;
  // Newest run first, and within a run the query's own order.
  const { runs } = await queries.changes();
  const rows = runs
    .flatMap((run) => run.changes)
    .slice(0, shown)
    .map((c) => changeRow(c, lang, meta, t));
  if (rows.length === 0) return null;
  return (
    <LatestChanges
      id="latest"
      name={t("latest.name")}
      rows={rows}
      all={{ href: pathIn(CHANGES_PATH, lang, meta), text: t("latest.all") }}
    />
  );
}
