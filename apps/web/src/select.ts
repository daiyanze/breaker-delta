/**
 * Which query layer the site reads, from configuration. Shared by the
 * Cloudflare and the local adapter so both behave the same. With
 * `READ_SOURCE=fixtures` the site reads `@bd/fixtures` (issue #162) and
 * `?set=` picks a set; otherwise it serves the placeholder. The database
 * query layer (`src/queries`, #57) is not wired in yet. `cards` draws the
 * share cards (#129); null where there is no pipeline to ask.
 */
import { createFixtureReadQueries, DEFAULT_FIXTURE_SET, isFixtureSetName } from "@bd/fixtures";
import type { ShareCards } from "@bd/ports";
import { type ApiRate, createRateLimiter, DEFAULT_API_RATE } from "./core/api.ts";
import { createSite } from "./core/site.ts";

export interface SiteVars {
  /** "fixtures" reads from `@bd/fixtures`. */
  READ_SOURCE?: string | undefined;
  /** Fixture set used when `?set=` is not given. */
  FIXTURE_SET?: string | undefined;
  /** Requests a client may make to `/api/v1` per minute (#68); 60 when unset or invalid. */
  API_RATE_LIMIT?: string | undefined;
}

/**
 * One limiter for the process (on Cloudflare, the isolate): a site is made
 * per request, and the counts have to outlive it.
 */
const limiter = createRateLimiter(() => Date.now());

/** The configured rate: a whole number of requests per minute, else the default. */
export function apiRate(vars: SiteVars): ApiRate {
  const limit = Number(vars.API_RATE_LIMIT);
  if (vars.API_RATE_LIMIT === undefined || !Number.isInteger(limit) || limit < 1) {
    return DEFAULT_API_RATE;
  }
  return { ...DEFAULT_API_RATE, limit };
}

export function handle(
  request: Request,
  vars: SiteVars,
  cards: ShareCards | null = null,
): Promise<Response> {
  const api = { limiter, rate: apiRate(vars) };
  if (vars.READ_SOURCE !== "fixtures") return createSite(() => null, null, api).fetch(request);
  const set = new URL(request.url).searchParams.get("set") ?? vars.FIXTURE_SET;
  const name = set ?? DEFAULT_FIXTURE_SET;
  if (!isFixtureSetName(name)) {
    return Promise.resolve(new Response("unknown fixture set", { status: 404 }));
  }
  return createSite(() => createFixtureReadQueries(name), cards, api).fetch(request);
}
