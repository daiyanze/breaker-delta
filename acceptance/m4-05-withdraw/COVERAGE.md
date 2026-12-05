# Coverage of m4-05-withdraw

- not covered: [M4-05] Withdraw and correct. (No check corrects a summary: the checks withdraw one only. A correction's note on the topic page is left unchecked.)
- not verified: Apply to any summary. (The checks withdraw one summary, the latest published version of a wave that registered its prediction, from the fake model's first run; no earlier version, no later version, no summary of a topic that is not a wave.)
- not verified: purge caches immediately. (Check 1 sees the local site's cached topic page stop showing the summary at once after the desk action; it does not name the mechanism, and the Cloudflare cache, `SiteCacheEntrypoint` over the service binding and other isolates' copies, is not run.)
- not covered: emit a change event. (No check reads a `withdrawn` row in `events` or the Changes page.)
- not verified: A withdrawn summary stops showing within one minute. (Check 1 calls the desk's withdraw action in process on `pipeline.desk`, found by name as `withdraw.ts` describes, not through a desk page over HTTP, and not on Cloudflare; it reads the topic page and the topic's API from the real local site, not the front page, the share card or the emails.)
- not verified: Its prediction remains. (Check 2 reads the prediction back from the database, the topic's API and the topic page after the same in-process withdrawal; not on Cloudflare, not on the track record page.)
- not covered: M4-01, M3-15
- not covered: Acceptance criteria met
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken
- not covered: Size: M (rough estimate). Owner: Can be implemented by Claude; the owner reviews and merges.
