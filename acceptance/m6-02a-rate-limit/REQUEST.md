[M6-02a] A rate limit that holds across Workers isolates

## Summary
Found by the security review (#97). The API limiter (`apps/web/src/core/api.ts`, `createRateLimiter`) counts in memory, in one Worker isolate. On Cloudflare a busy site runs many isolates in many locations, so a client spread over them gets the `apiRateLimit` setting's budget once per isolate, and a restarted isolate starts at zero. HTML pages and `/search` have no limit at all. Most pages come from the cache (#35), but `/search` and `/api/v1/topics/:slug` with a new slug read the database on every request.

Proposal: use the Workers Rate Limiting binding (`ratelimits` in `apps/web/wrangler.jsonc`, so configuration stays code, ADR 0019). Key it on `CF-Connecting-IP` and apply it to `/api/v1` and `/search`. Keep the in-memory limiter for local mode, which has one process. The binding's limit and period are fixed in `wrangler.jsonc`, not read from settings, so either record that exception to invariant 9 or keep `apiRateLimit` as the in-process limit on top.

## Acceptance criteria
- [ ] On Cloudflare, requests to `/api/v1` and `/search` past the limit get a 429 whichever isolate serves them.
- [ ] Local mode keeps working with no Cloudflare binding (invariant 8).
