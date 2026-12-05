## Summary
What readers see when something fails.

## What to build
Partial failure: only the section whose data is missing is replaced by an explanation; the rest renders. Whole-page failure: keep the masthead, one paragraph and a retry button. 404: a lifebuoy illustration and two ways out (front page, search).

## Design
- Boards: 20, 21. Files in [`design/boards/`](https://github.com/daiyanze/breaker-delta/tree/develop/design/boards): `Errors2.dc.html`, `NotFound2.dc.html`. The index is in [`design/README.md`](https://github.com/daiyanze/breaker-delta/tree/develop/design/README.md).
- Components: `design/system/components/EmptyState/`.
- Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
- Take colour, type size and spacing from the design system's tokens; do not hard-code values.
- The boards were never rendered and checked. Where a board and the design system's written description disagree, follow the design system and note it here. Data on the boards is sample data. Read `design/README.md` first.

## Acceptance criteria
- [ ] Every error message says what happened and what to do; the wording comes from the table on board 20.
- [ ] An unknown URL returns status 404.
- [ ] Board 20 itself is not built as a page.
- [ ] Matches the boards at desktop and phone widths.
- [ ] Correct in light and dark themes.
- [ ] No horizontal scrollbar.

## Depends on
- UI-07 (#110)
- UI-34 (#137)
- #162 for its data: build against the read contracts and fixtures. It does not need the pipeline or the database.

## Definition of done
- [ ] Acceptance criteria met
- [ ] `bun run check` passes
- [ ] Rule changes are tested
- [ ] No invariant in `CLAUDE.md` is broken
