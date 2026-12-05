# Coverage: mail-package

Sentences of REQUEST.md that no check proves, or whose check cannot see the real thing.

- not covered: Build the UI foundation that ADR 0020 decides, so every page, desk tab, email and share card is made from one package. (the goal, not a deliverable)
- not verified: Values come from `@bd/ui/tokens` as literals (light theme, inline styles). (check 1 proves no `var(` and font stacks ending in a generic family; no check proves each colour or size equals a token's light value)
- not covered: the pipeline picks the entry and passes it as `data`. (no pipeline code sends the confirm email yet; checks 6 and 7 pass the entry the same way, but nothing proves the pipeline does)
- not covered: Choose the React Email import that keeps the Worker bundle small (`react-email` 6 or `@react-email/render` with components) and record the size in the PR. (check 3 only needs a react-email or `@react-email/*` dependency; the choice and the PR text are not checked. Check 4 prints the dry-run bundle size for the writer to copy)
- not covered: the pipeline Worker's dry-run size, with the template imported, is in the PR. (PR text; check 4 proves the template is in the dry-run bundle and prints its size)
- not covered: #143 builds the three subscriber emails on this. (future work)
- not verified: The Cloudflare smoke run renders the template in the Workers runtime. Check 4 builds with `bun x --bun wrangler deploy --dry-run` and runs `scripts/cloudflare-smoke.ts` locally (miniflare and workerd from node_modules). It ran here with the network up; wrangler's dry-run and miniflare needed nothing remote, but it has not been run with the network cut off. It takes about 3 minutes.

How each check reads a sentence it does cover, where the reading is a choice:

- Check 1, "no web font the text depends on": no `@font-face`, `@import`, font link, font service or font file in the HTML, and every `font-family` (and `font` shorthand) stack ends in a generic family (serif, sans-serif, system-ui, ...).
- Check 6, "markers only": after the markers are removed, the HTML's visible text (body text, `<title>`, alt, title and aria-label attributes) and the text version may hold punctuation and whitespace, but no letter or digit. Markers look like URLs and match case-insensitively, so a URL field accepts them and an upper-cased heading still counts. A field the template reads that the `en` entry lacks gets its own marker.
- Check 7: the fields counted are those the marker render shows; a `{placeholder}` in an entry's text is matched by the parts around it.
- Checks 5 and 8 change the tree only for the length of a run: check 5 rewrites `apps/web/package.json` and `packages/ui/package.json` and restores them byte for byte; check 8 changes nothing on disk (a Bun preload alters `mail-strings.ts` and `@bd/contracts`' `languages` default as they load). Check 4 edits the file that declares `renderConfirm` for one build and restores it. Do not run checks 4 and 5 while another process edits those files.
- Check 4's dry-run of `apps/web` also writes `apps/web/public/client/` (git-ignored), as CI's build does.
