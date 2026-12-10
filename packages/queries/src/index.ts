/**
 * The database query layer (#57): the read contracts' `ReadQueries` over the
 * Database port, on bun:sqlite and D1 alike. It passes the same contract
 * checks as the fixture layer (ADR 0017) and never writes (invariant 7).
 *
 * Make one per request: the clock, the settings and the board are read once,
 * so every part of a page is as of the same run.
 */
import type { ReadQueries, Settings } from "@bd/contracts";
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

function readQueriesOver(ctx: QueryContext): ReadQueries {
  // Read once per context, as its settings and board are: the site asks for
  // it before the page, and most pages ask again (#514).
  let meta: ReturnType<typeof siteMeta> | undefined;
  return {
    siteMeta: () => {
      meta ??= siteMeta(ctx);
      return meta;
    },
    edition: (opts) => edition(ctx, opts),
    editionList: (opts) => editionList(ctx, opts),
    changes: (opts) => changes(ctx, opts),
    topic: (slug) => topic(ctx, slug),
    echoes: (opts) => echoes(ctx, opts),
    trackRecord: () => trackRecord(ctx),
    sources: () => sources(ctx),
    source: (groupId) => source(ctx, groupId),
    search: (query) => search(ctx, query),
    shareCard: (key) => shareCard(ctx, key),
  };
}
