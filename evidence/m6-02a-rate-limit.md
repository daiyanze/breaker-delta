# Evidence: m6-02a-rate-limit

**pass** · 2 of 2 checks pass · head 7744f730 · plan 1f10a80 · lock d0235a67cf76
2026-12-06T08:43:49.151Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: On Cloudflare, requests to `/api/v1` and `/search` past the limit get a 429 whichever isolate serves them. (The isolates are Bun processes and the binding is a fake with one exact shared count; the real Workers Rate Limiting binding, its per-location counting and its eventual consistency are not run.)
- not verified: On Cloudflare a busy site runs many isolates in many locations, so a client spread over them gets the `apiRateLimit` setting's budget once per isolate, and a restarted isolate starts at zero. (Isolates and a restart are stood in for by processes and a new process; locations are not.)
- not verified: Proposal: use the Workers Rate Limiting binding (`ratelimits` in `apps/web/wrangler.jsonc`, so configuration stays code, ADR 0019). (Check 1 reads the binding's name and limit from `wrangler.jsonc`, but cannot see Cloudflare apply it.)
- not covered: HTML pages and `/search` have no limit at all. (HTML pages other than `/search` are not checked; the proposal limits only `/api/v1` and `/search`.)
- not covered: Most pages come from the cache (#35), but `/search` and `/api/v1/topics/:slug` with a new slug read the database on every request. (The checks send `/api/v1/board`, not `/api/v1/topics/:slug`, and no check counts database reads.)
- not covered: The binding's limit and period are fixed in `wrangler.jsonc`, not read from settings, so either record that exception to invariant 9 or keep `apiRateLimit` as the in-process limit on top. (Neither the record nor the choice is checked; the fake binding never resets, so the period is not checked.)
- not covered: Found by the security review (#97). (History, not behaviour.)

## Request

> [M6-02a] A rate limit that holds across Workers isolates
> 
> ## Summary
> Found by the security review (#97). The API limiter (`apps/web/src/core/api.ts`, `createRateLimiter`) counts in memory, in one Worker isolate. On Cloudflare a busy site runs many isolates in many locations, so a client spread over them gets the `apiRateLimit` setting's budget once per isolate, and a restarted isolate starts at zero. HTML pages and `/search` have no limit at all. Most pages come from the cache (#35), but `/search` and `/api/v1/topics/:slug` with a new slug read the database on every request.
> 
> Proposal: use the Workers Rate Limiting binding (`ratelimits` in `apps/web/wrangler.jsonc`, so configuration stays code, ADR 0019). Key it on `CF-Connecting-IP` and apply it to `/api/v1` and `/search`. Keep the in-memory limiter for local mode, which has one process. The binding's limit and period are fixed in `wrangler.jsonc`, not read from settings, so either record that exception to invariant 9 or keep `apiRateLimit` as the in-process limit on top.
> 
> ## Acceptance criteria
> - [ ] On Cloudflare, requests to `/api/v1` and `/search` past the limit get a 429 whichever isolate serves them.
> - [ ] Local mode keeps working with no Cloudflare binding (invariant 8).

## Project tests: pass

`bun test`

## Passed

### 1-cloudflare-429-any-isolate.mjs: pass

Before, at the lock (1):
```
FAIL: apps/web/wrangler.jsonc has no ratelimits binding; /api/v1/board from one client over 2 isolates: 64 requests, no 429
```
Now (0):
```
On the Cloudflare adapter, past the rate limiting binding's limit, /api/v1/board 429 from request 121 in all 3 isolates and a new one; /search?q=chip 429 from request 121 in all 3 isolates and a new one; another client is still served
```

### 2-local-mode-no-binding.mjs: pass

Before, at the lock (1):
```
FAIL: /search has no limit in local mode: 61 requests from one client, no 429
```
Now (0):
```
Local mode with no Cloudflare binding serves pages, /api/v1 (429 after 60) and /search (429 from request 61) from the in-memory limiter
```
