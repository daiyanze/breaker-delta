/**
 * Which query layer the site reads, from configuration. Shared by the
 * Cloudflare and the local adapter so both behave the same (ADR 0021,
 * section 7). With `READ_SOURCE=fixtures` the site reads `@bd/fixtures`
 * (issue #162), whether or not there is a database, and `?set=` picks a
 * set. Otherwise it reads the content database the adapter opens through
 * `data.db`: the placeholder while there is none (no binding, or no file
 * yet), the fresh page on an empty one, the last finished run after that.
 * `cards` draws the share cards (#129); null where there is no pipeline to
 * ask. `cache` is the adapter's page cache (#70), kept across requests;
 * null caches nothing.
 *
 * A database that cannot be read (it cannot be opened, has no tables, or
 * holds settings the schema refuses) is a plain 500 answered here, the same
 * on both runtimes: only what the opener and the functions of `ReadQueries`
 * throw (`createSite` passes them on to here). A page's own error is the
 * page that did not load (#138), answered by the site core.
 */
import type { ReadQueries, Settings } from "@bd/contracts";
import { createFixtureReadQueries, DEFAULT_FIXTURE_SET, isFixtureSetName } from "@bd/fixtures";
import type { Clock, Database, DeskActions, DeskMail, ShareCards, Subscriptions } from "@bd/ports";
import { createDatabaseLayer } from "@bd/queries";
import { createRateLimiter, type EdgeRateLimit } from "./core/api.ts";
import { type PageCache, stampOf } from "./core/cache.ts";
import { type Connection, createSite, type DeskVars } from "./core/site.ts";

export interface SiteVars extends DeskVars {
  /** "fixtures" reads from `@bd/fixtures`. */
  READ_SOURCE?: string | undefined;
  /** Fixture set used when `?set=` is not given. */
  FIXTURE_SET?: string | undefined;
  /** As the pipeline reads it: set and not empty, summaries come from a model settings do not name. */
  MODEL_DRIVER?: string | undefined;
  /**
   * The Workers Rate Limiting binding (#410), on Cloudflare only: counts
   * `/api/v1` and `/search` across isolates. Locally there is none.
   */
  RATE_LIMITER?: EdgeRateLimit | undefined;
}

/**
 * One limiter for the process (on Cloudflare, the isolate): a site is made
 * per request, and the counts have to outlive it.
 */
const limiter = createRateLimiter(() => Date.now());

/** What the adapter has to read. */
export interface SiteData {
  /**
   * The content database, or null while there is none. Called inside
   * `handle`'s try, for every path but `/health` and one with no language
   * and no route; never with `READ_SOURCE=fixtures`.
   */
  db: () => Database | null;
  clock: Clock;
  /** Where the one line about a database that cannot be read goes; the console by default. */
  log?: (line: string) => void;
}

/** What reading threw, kept apart from a page's own errors. */
class ReadFailure extends Error {
  override readonly cause: unknown;
  constructor(cause: unknown) {
    super("cannot read the database");
    this.cause = cause;
  }
}

const isReadFailure = (err: unknown) => err instanceof ReadFailure;

const failed = (err: unknown): never => {
  throw new ReadFailure(err);
};

/** Every function of `queries`, with what it throws marked as a read failure. */
function guarded(queries: ReadQueries): ReadQueries {
  const out: Record<string, unknown> = {};
  for (const [name, fn] of Object.entries(queries) as [string, (...a: unknown[]) => unknown][]) {
    out[name] = (...args: unknown[]) => {
      try {
        return Promise.resolve(fn(...args)).catch(failed);
      } catch (err) {
        return Promise.reject(new ReadFailure(err));
      }
    };
  }
  return out as unknown as ReadQueries;
}

/**
 * `<class> <code>` of what reading threw: from its `cause` when that is an
 * `Error`, else from itself. No message, SQL or parameter: they can hold
 * fetched text (invariant 6).
 */
export function describeReadError(err: unknown): string {
  const inner = err instanceof Error && err.cause instanceof Error ? err.cause : err;
  const name = inner instanceof Error ? inner.name : typeof inner;
  const code = (inner as { code?: unknown } | null)?.code;
  return `${name} ${typeof code === "string" && /^[A-Z0-9_]+$/.test(code) ? code : "no code"}`;
}

const cannotRead = () =>
  new Response("The site cannot read its database right now.\n", {
    status: 500,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });

/** What the site asks the pipeline for, over the service binding or in process. */
export interface Pipeline {
  cards: ShareCards | null;
  /** The desk's actions (#74); null where there is no pipeline to ask. */
  desk: DeskActions | null;
  /** The desk's Mail tab (#156); null or absent where there is no pipeline to ask. */
  deskMail?: DeskMail | null;
  /** The subscription flow (#81); null or absent where there is none to ask. */
  subscriptions?: Subscriptions | null;
}

/**
 * The shared cache in front of the site on Cloudflare (ADR 0027): `forward`
 * on the public entrypoint, `shared` on the cached one. Absent locally.
 */
export interface SharedCache {
  forward?: (url: URL) => Promise<Response>;
  shared?: boolean;
}

/**
 * `connection` is what the adapter saw on the socket, for the desk's "this
 * machine only" (#74); no address on Cloudflare.
 */
export async function handle(
  request: Request,
  vars: SiteVars,
  data?: SiteData,
  pipeline: Pipeline = { cards: null, desk: null },
  cache: PageCache | null = null,
  connection: Connection = { address: null },
  sharedCache: SharedCache = {},
): Promise<Response> {
  const { cards } = pipeline;
  const subscriptions = pipeline.subscriptions ?? null;
  const desk = { vars, actions: pipeline.desk, mail: pipeline.deskMail ?? null };
  // The rate is the `apiRateLimit` setting, read per request from `SiteMeta`.
  const api = { limiter, edge: vars.RATE_LIMITER ?? null };
  if (vars.READ_SOURCE === "fixtures") {
    const set = new URL(request.url).searchParams.get("set") ?? vars.FIXTURE_SET;
    const name = set ?? DEFAULT_FIXTURE_SET;
    if (!isFixtureSetName(name)) return new Response("unknown fixture set", { status: 404 });
    return createSite(() => createFixtureReadQueries(name), {
      cards,
      fixtures: true,
      desk,
      subscriptions,
      api,
      cache,
      cacheScope: () => Promise.resolve(`fixtures ${name}`),
      ...sharedCache,
    }).fetch(request, connection);
  }
  if (data === undefined) {
    return createSite(() => null, { cards, desk, subscriptions, api }).fetch(request, connection);
  }
  const layer = () => {
    let db: Database | null;
    try {
      db = data.db();
    } catch (err) {
      throw new ReadFailure(err);
    }
    if (db === null) return null;
    const made = createDatabaseLayer({
      db,
      clock: data.clock,
      writerOutsideSettings: (vars.MODEL_DRIVER ?? "") !== "",
    });
    settings = made.settings;
    return guarded(made.queries);
  };
  // The settings this request's layer read (`siteMeta` read them first): a
  // page is cached under them, so a settings change is seen at once (#70).
  let settings: (() => Promise<Settings>) | null = null;
  const cacheScope = async () => {
    const read = settings === null ? "none" : JSON.stringify(await settings().catch(failed));
    return `db ${await stampOf(read)}`;
  };
  try {
    return await createSite(layer, {
      cards,
      passes: isReadFailure,
      desk,
      subscriptions,
      api,
      cache,
      cacheScope,
      ...sharedCache,
    }).fetch(request, connection);
  } catch (err) {
    if (!(err instanceof ReadFailure)) throw err;
    (data.log ?? console.error)(`[site] cannot read the database: ${describeReadError(err.cause)}`);
    return cannotRead();
  }
}
