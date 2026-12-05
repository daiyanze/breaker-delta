# Coverage of desk-shell

- not verified: All 102 strings exist in three languages (`design/strings/desk-shell.json`). Check 1 reads all 102 from the site's string tables, but sees on screen only the frame's strings (top bar, tabs, the Settings title and the sign-in label); the strings of the other tabs' content are not seen on a page.
- not verified: The sign-in method is one of four (this machine only, password, Cloudflare Access, sign-in proxy) and is not hard-coded. For Cloudflare Access, check 2 answers the team's signing keys in process (`access-preload.ts`), since a check has no network; the real Access service is not used.
- not verified: Matches the boards at desktop and phone widths. Check 4 measures the top bar, the tabs and the Settings option at 1440 and 390 pixels; the rest of the likeness is for a person, from the pictures it saves.
- not verified: Correct in light and dark themes. Check 5 measures theme, top bar and text contrast on all five tabs; the rest is for a person, from the pictures it saves.
- not covered: Take colour, type size and spacing from the design system's tokens; do not hard-code values.
- not covered: The boards were never rendered and checked.
- not covered: Where a board and the design system's written description disagree, follow the design system and note it here.
- not covered: Data on the boards is sample data.
- not covered: Read `design/README.md` first.
- not covered: Live copies, owner only: canvas, design system.
- not covered: #162 for its data: build against the read contracts and fixtures.
- not covered: It does not need the pipeline or the database.
- not covered: The Mail tab is the sixth tab; see UI-53 (#156).
- not covered: `bun run check` passes.
- not covered: Rule changes are tested.
- not covered: No invariant in `CLAUDE.md` is broken.
