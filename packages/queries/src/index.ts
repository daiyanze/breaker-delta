/**
 * The database query layer (#57): the read contracts' `ReadQueries` over the
 * Database port, on bun:sqlite and D1 alike. It passes the same contract
 * checks as the fixture layer (ADR 0017) and never writes (invariant 7).
 *
 * Make one per request: the clock, the settings and the board are read once,
 * so every part of a page is as of the same run.
 */
import type { ReadQueries, Settings } from "@bd/contracts";
import { archive } from "./archive.ts";
import { shareCard } from "./cards.ts";
import { changes } from "./changes.ts";
import { type QueryContext, type QueryDeps, queryContext } from "./context.ts";
import { echoes } from "./echoes.ts";
import { edition, editionList, siteMeta } from "./editions.ts";
import { trackRecord } from "./record.ts";
import { search } from "./search.ts";
import { source, sources } from "./sources.ts";
import { topic } from "./topic.ts";

export type { QueryDeps, SourceFacts, SourceRow } from "./context.ts";

export function createDatabaseReadQueries(deps: QueryDeps): ReadQueries {
  return createDatabaseLayer(deps).queries;
}

/**
 * The query layer and the settings it reads, read once for both: the site's
 * page cache (#70) keys a page by them, so a settings change is seen on the
 * next request.
 */
export function createDatabaseLayer(deps: QueryDeps): {
  queries: ReadQueries;
  settings: () => Promise<Settings>;
} {
  const ctx = queryContext(deps);
  return { queries: readQueriesOver(ctx), settings: () => ctx.settings() };
}

/**
 * The layer over one context, which is one request's (`queryContext`). The
 * site meta and the latest edition are kept once read: the site reads the
 * meta before routing and the page reads it again, and every page reads the
 * latest edition for its masthead (#514).
 */
function readQueriesOver(ctx: QueryContext): ReadQueries {
  let meta: ReturnType<ReadQueries["siteMeta"]> | undefined;
  let latest: ReturnType<ReadQueries["edition"]> | undefined;
  return {
    siteMeta: () => {
      meta ??= siteMeta(ctx);
      return meta;
    },
    edition: (opts) => {
      if (opts?.slot !== undefined) return edition(ctx, opts);
      latest ??= edition(ctx);
      return latest;
    },
    editionList: (opts) => editionList(ctx, opts),
    changes: (opts) => changes(ctx, opts),
    topic: (slug) => topic(ctx, slug),
    echoes: (opts) => echoes(ctx, opts),
    trackRecord: () => trackRecord(ctx),
    sources: () => sources(ctx),
    source: (groupId) => source(ctx, groupId),
    search: (query) => search(ctx, query),
    shareCard: (key) => shareCard(ctx, key),
    archive: (opts) => archive(ctx, opts),
  };
}
