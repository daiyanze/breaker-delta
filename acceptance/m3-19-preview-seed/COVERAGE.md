# Coverage

Checks: `1-fresh-preview-shows-waves-and-echoes.sh` (`pages.ts`),
`2-seed-passes-read-contracts.sh` (`contracts.ts`),
`3-preview-binds-content-db-read-only.sh` (`binding.ts`), sharing `preview.ts`:
a fresh SQLite database with the migrations of
`apps/pipeline/wrangler.preview-db.jsonc` applied in name order, the seed
written by `bun scripts/seed-preview.ts <file>` and executed on it, and the
web Worker's real `fetch` given only the bindings of the `previews` block of
`apps/web/wrangler.jsonc`, on the real clock. Sentences of the request that no
check proves:

- not verified: A fresh preview environment shows waves and echoes after seeding. (Offline: no real Cloudflare preview, D1, `wrangler preview` or GitHub Actions run. D1 is stood in for by bun:sqlite behind a D1-shaped binding, the migrations are applied as `wrangler d1 migrations apply` does, not by wrangler, and static assets are not served by Cloudflare. The check reads the pages on today's clock, so a seed dated too far back fails it.)
- not verified: The seeded data passes the read contracts in #162, read through the query layer (#57). (Read through a bun:sqlite stand-in for the D1 binding, not real D1.)
- not verified: The web Worker's previews have a read-only binding to the preview content database (it never binds the private database, invariant 7). (The binding is read from the wrangler configuration a preview deploys with, not from a deployed preview. "Read-only" is shown by the Worker sending no write over many pages and the query layer refusing one: D1 has no read-only binding. There is no private database yet; the check shows the previews bind no database but the preview content database.)
- not covered: Show the preview seed on a preview: a fresh preview environment, seeded by the `seed-preview` workflow step (#246), shows waves and echoes on its pages. Split from #41, whose data side (#246) is done. (Covered only as criterion 1; the workflow step itself is not run.)
- not covered: Depends on #41, #57, #60, #63
- not covered: Open review notes on #246 to settle here or in their own issue: a partial load can block later seeds; two PRs seeding a fresh preview at once can race; the "load twice" test passes vacuously.
- not covered: Acceptance criteria met
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken
- not covered: Size: S (rough estimate). Owner: Can be implemented by Claude; the owner reviews and merges.
