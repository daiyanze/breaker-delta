# Coverage of m4-01-admin

- not covered: Sign-in is one of four methods chosen in configuration: this machine only (the local default), password, Cloudflare Access, or a sign-in proxy (#139, #152). Only the default, this machine only, is checked; the configuration names for the other three are not decided, so no check sets them.
- not covered: No method is hard-wired.
- not verified: writes go to the pipeline through an internal call. Check 2 sees only a service binding to a bd-pipeline desk entrypoint in `apps/web/wrangler.jsonc`, not a desk write travelling over it.
- not covered: every action is audited.
- not verified: The site itself still never writes. Check 2 reads the site's config and source for writes and runs `check:deps`; it cannot watch which process writes the database.
- not covered: Changed so that sign-in does not depend on Cloudflare Access (owner decision, 2026-11-20). Check 1 shows the desk opening locally with no Access, but not on a deployment without Access.
- not covered: The interface is called the desk in the UI.
- not covered: `bun run check` passes.
- not covered: Rule changes are tested.
- not covered: No invariant in `CLAUDE.md` is broken.
