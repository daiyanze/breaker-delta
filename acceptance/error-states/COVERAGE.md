# Coverage: error-states (#138)

All checks serve the real site core (`createSite` from `apps/web/src/core/site.ts`) over HTTP on 127.0.0.1 with the `busy` fixture set, the client CSS, fonts and icons, and read the pages in headless Chromium (`harness.ts`). A failure is made by making one read query reject (`?fail=<query>`, read by the harness only). If the work catches read errors only in an adapter (`src/local` or `src/cloudflare`) and not in the site core, these checks cannot see it.

- not verified: Every error message says what happened and what to do; the wording comes from the table on board 20. (Check 1 holds board 20's "This page did not load." message, its advice and "Try again" word for word. Board 20 has no wording for a single section that failed, so check 7 only sees that new explanatory words replace the section; whether they say what happened and what to do is not judged. Board 20's other rows, "The 14:00 scan did not finish.", "No summary yet." with its board-20 text, and "Silent, 5 scans missed", are not checked: the read contracts have no failed-scan field, and the summary and source rows belong to boards 51 and 15 already built.)
- not verified: 404: a lifebuoy illustration and two ways out (front page, search). (Check 9 proves one named illustration, not reused from the first run, and the two working ways out; that the drawing is a lifebuoy is for a person, from the picture `not-found-lifebuoy.png`.)
- not verified: Matches the boards at desktop and phone widths. (Check 4 measures the arrangement and the type sizes; likeness to the boards is for a person, from the pictures it saves.)
- not verified: Take colour, type size and spacing from the design system's tokens; do not hard-code values. (Checks 4 and 5 compare colours and type sizes with `design/system/tokens.json`; spacing is not measured; `bun run check` (`check-ui`) is what forbids literal values.)
- not covered: Components: `design/system/components/EmptyState/`.
- not covered: Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
- not covered: Where a board and the design system's written description disagree, follow the design system and note it here.
- not covered: The boards were never rendered and checked.
- not covered: Data on the boards is sample data. Read `design/README.md` first.
- not covered: #162 for its data: build against the read contracts and fixtures. It does not need the pipeline or the database.
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken
