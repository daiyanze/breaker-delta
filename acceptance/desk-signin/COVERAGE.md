# Coverage of desk-signin

- not verified: Shown according to the sign-in method chosen in settings: password (a field and a button), this machine only, Cloudflare Access, sign-in proxy (the last three show only the identity and an enter button). Checks 5 and 6 start the site with each method set in configuration and see each page; for Cloudflare Access the team's signing keys are answered in process (`access-preload.ts`), since a check has no network, so the real Access service is not used.
- not verified: In this-machine-only mode a visit from another address shows one sentence. The local site listens on loopback only, so check 4 makes the visit through a proxy's `X-Forwarded-For` header; a direct connection from another machine is not made.
- not verified: Matches the boards at desktop and phone widths. Check 6 measures the top bar, the cat, the heading, the controls and the red failures at 1440 and 390 pixels; the rest of the likeness is for a person, from the pictures it saves.
- not verified: Correct in light and dark themes. Check 7 measures the theme, the top bar, text contrast and the cat in every state; the rest is for a person, from the pictures it saves.
- not verified: After 5 failures sign-in pauses for 15 minutes and says at what time to try again. Check 2 sees the time 15 minutes on and that the pause holds at once; it does not wait 15 minutes to see sign-in open again.
- not covered: Take colour, type size and spacing from the design system's tokens; do not hard-code values.
- not covered: The boards were never rendered and checked.
- not covered: Where a board and the design system's written description disagree, follow the design system and note it here.
- not covered: Data on the boards is sample data.
- not covered: Read `design/README.md` first.
- not covered: Live copies, owner only: canvas, design system.
- not covered: #162 for its data: build against the read contracts and fixtures.
- not covered: It does not need the pipeline or the database.
- not covered: `bun run check` passes.
- not covered: Rule changes are tested.
- not covered: No invariant in `CLAUDE.md` is broken.
