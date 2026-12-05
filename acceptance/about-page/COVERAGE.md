# Coverage: about-page (#132)

Every check starts the real local site (`startSite` from `apps/web/src/local/server.ts`) on 127.0.0.1 with `READ_SOURCE=fixtures` (the `busy` fixture set behind the read contracts) and reads the pages in headless Chromium (`harness.ts`). The checks were dry-run against board 09's own markup served as `/about`: checks 1 to 4 pass on it; check 5 fails on it at 320 px (the board itself is 336 px wide there), while the site's existing pages are no wider than 320 px.

- not verified: Explains echoes, waves and verdicts, and who does what. (Checks 2 and 3 find the three-panel comic and the sections; whether the words explain anything is for a person.)
- not verified: A three-panel comic (echo, wave, verdict); the four parts of wave height and a decay chart; what counts as an independent source; Who does what (what the model wrote, what the code decided); Run your own; Take the data. (Check 3 finds each part in order, the four parts by name, a drawing in the height section, two lists in "Who does what", two ways in "Run your own" and links in "Take the data"; that the comic shows echo, wave and verdict and that the chart shows decay is for a person, from the pictures.)
- not verified: Matches the boards at desktop and phone widths. (Check 3 measures order and arrangement; likeness to boards 09 and 10 is for a person, from `about.desktop.png` and `about.phone.png`.)
- not verified: Correct in light and dark themes. (Check 4 measures ground, heading colour, contrast and drawing colours; the rest is for a person, from `about.<theme>.<width>.png`.)
- not verified: Take colour, type size and spacing from the design system's tokens; do not hard-code values. (Check 4 compares colours with `design/system/tokens.json`, check 3 the display face; type sizes and spacing are not measured; `bun run check` (`check-ui`) forbids literal values.)
- not covered: Boards: 09, 10. Files in `design/boards/`: `About2.dc.html`, `About2Mobile.dc.html`. The index is in `design/README.md`.
- not covered: Live copies, owner only: canvas, design system.
- not covered: The boards were never rendered and checked. Where a board and the design system's written description disagree, follow the design system and note it here.
- not covered: Data on the boards is sample data. Read `design/README.md` first.
- not covered: #162 for its data: build against the read contracts and fixtures. It does not need the pipeline or the database.
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken
