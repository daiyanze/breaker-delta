# Coverage: site-sources

- not covered: Every datum the site's query layer needs has an owner and the site reads the content database
- not covered: The decision and its contracts are in ADR 0021; the plan is `docs/plans/site-facts.yaml` (`site-sources`).
- not verified: `apps/web/src/queries` reads source facts from `source_groups`, `source_facts`, `source_texts` and `source_members` through `ctx.sources()`, one SELECT (probe P16) read once per request like `settings()` and `board()`. (check 4 sees at most one statement per table per request, not that it is one SELECT over all four or that it goes through `ctx.sources()`)
- not covered: `siteMeta` takes mail and analytics from one constant that names #157 and #155. (check 7 sees both off; nothing reads the constant or its comment)
- not verified: `writerOutsideSettings` is an input. (the behaviour test passes it as the ADR's `QueryDeps` field; nothing typechecks the declared shape)
- not covered: The written world in `apps/web/test/world.ts` stores its sources as rows.
- not covered: It depends on `sources-step` because the seeded contract test asks for sources by id (probe P18).
- not covered: The comment on `QueryContext.board` states the exception of section 4, names inside finished and past editions included.
- not covered: Cloudflare's free plan allows 50 queries per request and a page has up to 53 today; the owner is on Workers Paid, with 1000 (2026-12-01).
- not covered: Not here: wiring (`wire-site`), the sources page (#136).
- not verified: A check in `apps/web/test/checks.ts`, so on bun:sqlite and, through `scripts/cloudflare-smoke.ts`, on D1. (check 3 runs every check of `checks.ts` on bun:sqlite and on D1 through its own Miniflare, and proves the rules with its own test on both; it cannot tell which of the writer's checks covers them, and does not run `cloudflare-smoke.ts`, which needs a built Worker)
- not verified: the writer's tests named by criteria 2, 4, 5, 6 and 7 pass, but a check cannot see that each covers every clause; each clause is proved instead by `site-sources.behaviour.ts`, written from ADR 0021 section 4.
- not covered: Depends on #325, #322.
