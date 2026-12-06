# Evidence: m6-03-traffic-drill

**pass** · 1 of 1 checks pass · head cf4faeb3 · plan 48d100b · lock f8d97740f549
2026-12-06T10:21:37.498Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: Simulate launch-day traffic. Check 1 runs `bun run drill` in local mode and requires at least 300 cacheable page requests with a hit ratio of at least 80%; whether that volume and mix is like a real launch day is for a person to judge.
- not verified: Pages are served from cache and database reads stay within expectations. Check 1 sees this on the local adapter (Bun, SQLite, the in-process page cache); the Cloudflare adapter (D1, per-isolate caches) is not driven, so the hosted site's cache hits and D1 reads are not seen.
- not covered: Depends on M3-15.

## Request

> [M6-03] Traffic drill
> 
> ## Summary
> Simulate launch-day traffic.
> 
> ## Acceptance criteria
> - [ ] Pages are served from cache and database reads stay within expectations.
> 
> ## Depends on
> M3-15

## Project tests: pass

`bun test`

## Passed

### 1-cache-holds-traffic.mjs: pass

Before, at the lock (1):
```
FAIL: there is no traffic drill: package.json has no `drill` script (`bun run drill`)
```
Now (0):
```
bun run drill: 393/401 pages from cache (98.0%), 2071 database statements, exit 0; with the cache broken 17398 statements and the drill fails (exit 1)
```
