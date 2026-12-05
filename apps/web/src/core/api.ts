/**
 * The public read-only API (#68): `/api/v1` serves four of the read models
 * (#162) as JSON, unchanged, so it passes the same contract checks as the
 * query layer behind it. It answers GET and HEAD only; there is no write
 * endpoint, and any other method is a 405. Each client may make the
 * `apiRateLimit` setting's requests a minute, read from `SiteMeta` like the
 * site's other settings (invariant 9); past it, a 429 with `Retry-After`.
 *
 * The read models hold every language, so the API has no language prefix.
 */
import { type ReadQueries, SettingsSchema } from "@bd/contracts";

export const API_PREFIX = "/api/v1";

/** The rate a client may read the API at: `limit` requests per `windowMs`. */
export interface ApiRate {
  limit: number;
  windowMs: number;
}

/** The `apiRateLimit` setting counts requests per minute. */
export const API_WINDOW_MS = 60_000;

/**
 * The setting's default from `@bd/contracts`: the limit with no query layer
 * configured, when there is no `SiteMeta` to read it from.
 */
export const DEFAULT_API_RATE_LIMIT: number = SettingsSchema.shape.apiRateLimit.parse(undefined);

/**
 * Counts requests per client in fixed windows. The state is in memory: on
 * Cloudflare that is one isolate's, so the limit holds per isolate, not
 * across the edge. Only the current window's clients are kept.
 */
export interface RateLimiter {
  /** Counts one request; the seconds to wait when it is over the rate, else null. */
  take(client: string, rate: ApiRate): number | null;
}

export function createRateLimiter(now: () => number): RateLimiter {
  let windowStart = Number.NEGATIVE_INFINITY;
  let windowMs = 0;
  let counts = new Map<string, number>();
  return {
    take(client, rate) {
      const t = now();
      if (rate.windowMs !== windowMs || t >= windowStart + windowMs) {
        windowMs = rate.windowMs;
        windowStart = t - (t % windowMs);
        counts = new Map();
      }
      const count = (counts.get(client) ?? 0) + 1;
      counts.set(client, count);
      if (count <= rate.limit) return null;
      return Math.max(1, Math.ceil((windowStart + windowMs - t) / 1000));
    },
  };
}

export interface ApiOptions {
  limiter: RateLimiter;
}

/** The read model each path serves; null when the key names nothing. */
const ENDPOINTS: readonly {
  pattern: URLPattern;
  read(q: ReadQueries, params: Readonly<Record<string, string | undefined>>): Promise<unknown>;
}[] = [
  { pattern: new URLPattern({ pathname: `${API_PREFIX}/board` }), read: (q) => q.edition() },
  { pattern: new URLPattern({ pathname: `${API_PREFIX}/changes` }), read: (q) => q.changes() },
  {
    pattern: new URLPattern({ pathname: `${API_PREFIX}/topics/:slug` }),
    read: (q, p) => q.topic(p.slug ?? ""),
  },
  { pattern: new URLPattern({ pathname: `${API_PREFIX}/record` }), read: (q) => q.trackRecord() },
];

export const isApiPath = (pathname: string) =>
  pathname === API_PREFIX || pathname.startsWith(`${API_PREFIX}/`);

const error = (status: number, message: string, headers: Record<string, string> = {}) =>
  Response.json({ error: message }, { status, headers });

/**
 * The client a request counts against: the address Cloudflare puts in
 * `CF-Connecting-IP` (a client cannot set it there). Locally the site
 * listens on localhost and every request shares one budget.
 */
const clientOf = (request: Request) => request.headers.get("cf-connecting-ip") ?? "local";

/** `q` is null when no query layer is configured: every read is a 404. */
export async function serveApi(
  request: Request,
  url: URL,
  q: ReadQueries | null,
  options: ApiOptions,
): Promise<Response> {
  const limit = q === null ? DEFAULT_API_RATE_LIMIT : (await q.siteMeta()).apiRateLimit;
  const wait = options.limiter.take(clientOf(request), { limit, windowMs: API_WINDOW_MS });
  if (wait !== null) {
    return error(429, "rate limit exceeded", { "retry-after": String(wait) });
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    return error(405, "the API is read-only", { allow: "GET, HEAD" });
  }
  if (q === null) return error(404, "not found");
  for (const endpoint of ENDPOINTS) {
    const found = endpoint.pattern.exec(url);
    if (found === null) continue;
    const body = await endpoint.read(q, found.pathname.groups);
    if (body === null) return error(404, "not found");
    return Response.json(body);
  }
  return error(404, "not found");
}
