# 0024 The read query layer is a package

Date: 2026-12-06. Status: proposed (#157). Amends 0021, section 4 (where the
query layer lives) and changes a premise of 0022 (shape A).

## Decision

The database query layer (#57), the read contracts' `ReadQueries` over the
Database port, moves from `apps/web/src/queries` to its own package,
`packages/queries` (`@bd/queries`). Its code does not change. Its rule in
`scripts/check-deps.ts` stays what it was: `@bd/contracts`, `@bd/core`,
`@bd/db`, the ports and drizzle, nothing else. It never writes (invariant 7);
on D1 it reads through `readOnly`.

Two apps import it:

- `apps/web/src/select.ts`, which picks it or the fixtures, as before;
- `apps/pipeline/src/core`, whose emails take their content from it.

## Why

The edition emails (#83, #157) are rendered by `apps/pipeline` from the read
queries: `apps/pipeline/src/core/mail.ts` already takes a `ReadQueries`.
With the layer inside `apps/web`, the pipeline could not import it, and
would need a second copy of the edition, the topic lookup, the rank and the
headline rules. Two copies would let an email and the page it links to
disagree. One package keeps one layer.

## Consequence

- The pipeline reads the content database it writes with the same queries
  the site uses. Only reading: the layer has no write path.
- 0022 chose shape B for share cards partly because the pipeline could not
  import the query layer. That reason is gone; the other reasons for B (the
  page's address and the site's host are the site's, and a site on fixtures
  draws fixture cards) still hold, so 0022 does not change.
- `apps/web/src/core` still reads through the read contracts only; it gets
  no `reach` to `@bd/queries`.
