# Coverage: confirm-pages (#148)

The checks look at the landing states in the local component catalog `/_catalog`: the route that shows them needs the subscription backend (#81), which is not built.

- not covered: needs #81: Where the button in the confirmation email leads.
- not covered: needs #81: Link older than 48 hours: (the checks see the expired state, not a link's age deciding which state shows.)
- not covered: needs #81: Clicking the same confirmation link a second time still shows the success page.
- not covered: needs #81: On expiry the address is not kept;
- not verified: after sending again the page says "Sent". (Check 1 proves the expired page has a state that says "Sent"; that the button sends and leads there needs #81.)
- not covered: needs #81: Neither page is indexed by search engines.
- not verified: Matches the boards at desktop and phone widths. (Check 2 proves the parts and their arrangement of each state at 1440 and 390 px; the site's masthead and footer come with the page, #81; how closely the whole matches is judged by a person from the pictures.)
- not verified: Correct in light and dark themes. (Check 3 sees the states alone in the catalog, not on the live page.)
- not verified: No horizontal scrollbar. (Check 4 sees the states alone in the catalog, not on the live page.)
- not verified: Take colour, type size and spacing from the design system's tokens; do not hard-code values. (Check 3 proves paper and ink equal the tokens; type size and spacing only by `scripts/check-ui.ts` in `bun run check`.)
- not covered: Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
- not covered: The boards were never rendered and checked.
- not covered: Where a board and the design system's written description disagree, follow the design system and note it here.
- not covered: Data on the boards is sample data.
- not covered: Read `design/README.md` first.
- not covered: UI-40 (#143)
- not covered: UI-43 (#146)
- not covered: #162 for its data: build against the read contracts and fixtures.
- not covered: It does not need the pipeline or the database.
- not covered: Related: #81.
- not covered: Acceptance criteria met
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken
