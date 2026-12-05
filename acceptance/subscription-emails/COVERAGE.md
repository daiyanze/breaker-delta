# Coverage: subscription-emails

Sentences of REQUEST.md that no check proves, or whose check cannot see the real thing.

- not covered: The three emails subscribers receive. (the summary; checks 1 to 5, 7 to 9 render all three, but nothing proves they are the only ones)
- not covered: Three templates. (the checks call the pipeline's three functions; nothing proves each is its own `@bd/mail` template)
- not covered: Confirm subscription: one sentence and one button.
- not covered: Weekly edition (Mondays): a bar chart of waves formed each day of the week, the seven highest waves, verdicts due this week. (check 3 only needs the chart's seven day names as text with images off; the Monday schedule, the counts, the seven waves and the verdicts are not checked)
- not covered: Morning edition: wave-count tag, the highest wave, four "Also up" items, verdicts due today, one line on the ebb, and links to unsubscribe and to switch to weekly. (check 3 proves the tallest wave is named, check 5 the unsubscribe link; the tag, the four items, the verdicts, the ebb line and the switch-to-weekly link are not checked)
- not covered: Built with React Email.
- not covered: Boards: 29. Files in [`design/boards/`](https://github.com/daiyanze/breaker-delta/tree/develop/design/boards): `Email2.dc.html`. The index is in [`design/README.md`](https://github.com/daiyanze/breaker-delta/tree/develop/design/README.md).
- not covered: Components: `design/system/components/EmailTemplate/`.
- not covered: Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
- not covered: Take colour, type size and spacing from the design system's tokens; do not hard-code values.
- not covered: The boards were never rendered and checked. Where a board and the design system's written description disagree, follow the design system and note it here. Data on the boards is sample data. Read `design/README.md` first. (notes for the issue, not behaviour)
- not verified: 600px, single column, light only. (check 1 measures in headless Chromium, not in mail apps; "single column" is read as no two blocks of 40+ characters of running text side by side)
- not verified: When fonts cannot load, Georgia and system fonts keep it readable. (check 2 reads Chromium's computed font stacks with every request refused; it does not open the email in a mail app that strips fonts, and "readable" is read as every stack naming Georgia or a listed system font and ending in a generic family)
- not verified: With images off the content is complete. (check 3 removes images and inline SVG from the HTML and looks for alt text, the tallest wave and the seven day names; it cannot know every piece of content the writer put in an image)
- not verified: The confirmation link is valid for 48 hours. (no subscribe endpoint exists to call; check 6 runs the writer's own tests named for 48 hours and cannot see that they test the link's real life)
- not verified: Each subscriber gets the email in their language. (check 8 passes the language to the pipeline's functions; that the sender reads it from the subscriber's row is not checked, since no send path exists)
- not covered: Emails are rendered and sent by `apps/pipeline`; (check 9 proves the pipeline renders all three and its MailEntrypoint offers each; no code sends an edition yet, so "sent" is not checked)
- not verified: `apps/web` never sends mail. (check 9 scans apps/web's files for mail bindings, libraries, SMTP and send calls; a sender built at run time would pass)
- not covered: UI-05 (#108)
- not covered: #273 (`@bd/mail`, ADR 0020)
- not covered: #162 for its data: build against the read contracts and fixtures. It does not need the pipeline or the database. (the checks pass a fixture ReadQueries; nothing proves the code uses no database)
- not covered: Related: #83, #81. #83 has been updated to cover the weekly edition.
- not covered: Acceptance criteria met (the checks above)
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken

How the checks reach the emails, where that is a choice:

- Every check except 6 renders through `acceptance/subscription-emails/render-emails.mjs` (under Bun). It imports `apps/pipeline/src/core/mail.ts` and finds one exported function per email by name: one with "confirm", one with "morning" or "daily", one with "weekly". Each is called with `{ lang, siteName, origin, href, queries, now }`, where `queries` is a `ReadQueries` over the `busy` fixture set and `now` is one hour after its latest edition starts; any other string field the function reads gets a marker URL `https://breakerdelta.test/k/<field>`. A field of another type is not supplied.
- Check 7 changes only what `queries.topic()` returns: every published summary gets marker text, labelled "unverified" or not. It needs the morning email to show a verified summary from there, in every language.
- Check 5 finds the unsubscribe link in English by its text ("unsubscribe"), then the same address in Chinese and Japanese (a language code in the path or query may differ).
- Check 9 also needs a confirm, a morning and a weekly method on `MailEntrypoint` in `apps/pipeline/src/cloudflare/worker.ts`.
- Checks 1, 2 and 4 use the headless Chromium that `bun run ui:browser` installs, with every request refused. Check 1 saves `email-confirm-en.png`, `email-morning-en.png` and `email-weekly-en.png` in `$ONUS_PICTURES` when it is set.
