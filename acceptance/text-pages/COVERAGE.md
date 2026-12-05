# Coverage: text-pages

Sentences of REQUEST.md that no check proves, or whose check cannot see the real thing.

- not covered: Before launch the wording has had legal review, and the retention periods and email addresses in the text are the real ones (email deleted within 30 days of unsubscribing, unconfirmed addresses after 48 hours, server logs kept 14 days; privacy@ and corrections@breakerdelta.com). (The legal review half only: no check can see whether a lawyer read the text. `4-real-facts.mjs` proves the periods and addresses.)
- not covered: Take colour, type size and spacing from the design system's tokens; do not hard-code values. (`6-themes.mjs` proves the colours equal the tokens; type size and spacing tokens are not checked here. `scripts/check-ui.ts` in `bun run check` rejects literal values.)
- not covered: The boards were never rendered and checked. Where a board and the design system's written description disagree, follow the design system and note it here.
- not covered: Data on the boards is sample data. Read `design/README.md` first.
- not covered: Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
- not covered: Add both links to the footer. (Partly: `3-languages.mjs` proves the front page's footer links to both pages in each language; the footer of every other page is not checked one by one.)
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken
- not covered: UI-03 (#106), UI-08 (#111), Related: #87. (Dependencies and links, nothing to prove.)
