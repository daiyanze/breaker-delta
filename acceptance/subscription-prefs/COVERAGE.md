# Coverage: subscription-prefs (#149)

The checks look at the preferences states in the local component catalog `/_catalog`: the route that shows the page, reads the link's token and changes or deletes the subscription needs the subscription backend (#81), which is not built, and `apps/web` may not import pipeline code.

- not verified: Where subscribers change how often they hear from us. (Check 2 proves the page offers the three choices and a save button; that saving changes anything needs #81.)
- not covered: needs #81: Reached from the "switch to weekly" and "switch to daily" links in emails and from the button on the confirmation page.
- not verified: A yellow notice at the top says what was just changed and when the next email arrives, with undo. (Check 1 proves the notice's states in the catalog: sun, above the options, the next email's time, an undo control, and in English the change matching the chosen option; that undo works and the notice follows a real change needs #81.)
- not verified: Under it, one of three: every morning, every Monday, none. (Check 2, in the catalog, not on the live page: #81.)
- not verified: Plus email language and a save button. (Check 2, in the catalog; that the language and the choice are saved needs #81.)
- not covered: Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
- not verified: Take colour, type size and spacing from the design system's tokens; do not hard-code values. (Check 5 proves paper, ink and sun equal the tokens; type size and spacing only by `scripts/check-ui.ts` in `bun run check`.)
- not covered: The boards were never rendered and checked.
- not covered: Where a board and the design system's written description disagree, follow the design system and note it here.
- not covered: Data on the boards is sample data.
- not covered: Read `design/README.md` first.
- not covered: needs #81: A link in an email takes effect on click; the page only shows the result.
- not covered: needs #81: Choosing "none" is the same as unsubscribing and goes to the unsubscribed page.
- not covered: needs #81: The link carries a token; no password is needed.
- not covered: needs #81: The page is not indexed by search engines.
- not verified: The radio options work from the keyboard. (Check 3 drives the states alone in the catalog with real key presses; on the live page, inside the masthead and footer, needs #81.)
- not verified: Matches the boards at desktop and phone widths. (Check 4 proves the parts and their arrangement at 1440 and 390 px; the site's masthead and footer come with the page, #81; how closely the whole matches is judged by a person from the pictures.)
- not verified: Correct in light and dark themes. (Check 5 sees the states alone in the catalog, not on the live page.)
- not verified: No horizontal scrollbar. (Check 6 sees the states alone in the catalog, not on the live page.)
- not covered: UI-42 (#145)
- not covered: UI-45 (#148)
- not covered: #162 for its data: build against the read contracts and fixtures.
- not covered: It does not need the pipeline or the database.
- not covered: Related: #81.
- not covered: Acceptance criteria met
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken
