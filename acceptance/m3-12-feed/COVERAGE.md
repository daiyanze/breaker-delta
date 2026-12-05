# Coverage

Checks: `1-feed-validates.sh` (the Atom feed is valid and its entries are
the wave-formed events) and `2-sitemap-languages.sh` (the sitemap lists
every page in every enabled language). Sentences of the request that no
check proves:

- not covered: machine-readable description (llms.txt): no criterion says what it must hold.
- not covered: robots rules: no criterion says what the rules are. `2-sitemap-languages.sh` follows a `Sitemap:` line in /robots.txt when there is one, but does not require one.
- not verified: The feed validates. The check reads the real site's feed against a local copy of the Atom rules (RFC 4287, which the W3C feed validator checks), not the W3C validator itself, because that needs the network.
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken
- not covered: Depends on M3-02
- not covered: Size: S (rough estimate). Owner: Can be implemented by Claude; the owner reviews and merges.
