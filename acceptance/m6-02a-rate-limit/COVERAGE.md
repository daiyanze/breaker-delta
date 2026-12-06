# Coverage: m6-02a-rate-limit (#410)

Checks: `1-cloudflare-429-any-isolate.mjs` (criterion 1), `2-local-mode-no-binding.mjs` (criterion 2).
Check 1 binds every `ratelimits` entry of `apps/web/wrangler.jsonc` by its `name`, with its `simple.limit`, to a fake binding shared by separate Bun processes that each load `apps/web/src/cloudflare/worker.ts`.
Check 2 reads the request's "keep the in-memory limiter for local mode" together with "apply it to `/api/v1` and `/search`": with no binding, local mode limits `/search` as well as `/api/v1`.

- not verified: On Cloudflare, requests to `/api/v1` and `/search` past the limit get a 429 whichever isolate serves them. (The isolates are Bun processes and the binding is a fake with one exact shared count; the real Workers Rate Limiting binding, its per-location counting and its eventual consistency are not run.)
- not verified: On Cloudflare a busy site runs many isolates in many locations, so a client spread over them gets the `apiRateLimit` setting's budget once per isolate, and a restarted isolate starts at zero. (Isolates and a restart are stood in for by processes and a new process; locations are not.)
- not verified: Proposal: use the Workers Rate Limiting binding (`ratelimits` in `apps/web/wrangler.jsonc`, so configuration stays code, ADR 0019). (Check 1 reads the binding's name and limit from `wrangler.jsonc`, but cannot see Cloudflare apply it.)
- not covered: HTML pages and `/search` have no limit at all. (HTML pages other than `/search` are not checked; the proposal limits only `/api/v1` and `/search`.)
- not covered: Most pages come from the cache (#35), but `/search` and `/api/v1/topics/:slug` with a new slug read the database on every request. (The checks send `/api/v1/board`, not `/api/v1/topics/:slug`, and no check counts database reads.)
- not covered: The binding's limit and period are fixed in `wrangler.jsonc`, not read from settings, so either record that exception to invariant 9 or keep `apiRateLimit` as the in-process limit on top. (Neither the record nor the choice is checked; the fake binding never resets, so the period is not checked.)
- not covered: Found by the security review (#97). (History, not behaviour.)
