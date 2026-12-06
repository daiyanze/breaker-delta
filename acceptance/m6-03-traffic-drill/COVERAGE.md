# Coverage of m6-03-traffic-drill

- not verified: Simulate launch-day traffic. Check 1 runs `bun run drill` in local mode and requires at least 300 cacheable page requests with a hit ratio of at least 80%; whether that volume and mix is like a real launch day is for a person to judge.
- not verified: Pages are served from cache and database reads stay within expectations. Check 1 sees this on the local adapter (Bun, SQLite, the in-process page cache); the Cloudflare adapter (D1, per-isolate caches) is not driven, so the hosted site's cache hits and D1 reads are not seen.
- not covered: Depends on M3-15.
