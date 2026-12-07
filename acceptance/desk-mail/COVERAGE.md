# Coverage: desk-mail (#156)

Every check runs local mode as a self-hoster does (`bun apps/local/start.ts`,
fixture sources, fake model, no network) and drives the desk's Mail tab in a
headless browser; mail goes to a fake SMTP server on 127.0.0.1. Checks that
need the send time start local mode on a chosen day and move its clock
(`clock-preload.ts`), and start runs with the pipeline's `/__tick`. What the
checks rely on beyond the code as it is is written at the top of `desk.mjs`:
the current mail setting names, the approved labels (with the reviewed
table's for "We wrote", "It should say", "Greeting", "Sign-off", "Each of
these people asked to be added", "Release"), and, for check 10, a DNS over
HTTPS JSON resolver at `MAIL_DNS_URL`.

Sentences of the request that no check proves, or that a check cannot see
in full:

- not verified: The sixth desk tab: see, hold and send email, and look after the list. (Checks 1 to 20 open it; check 18 sees it in sixth place. "Look after the list" is the sum of checks 7, 8, 9 and 14.)
- not verified: Next edition: preview, send a test to yourself, hold. (Preview: check 1; hold: check 6. "Send me a test" is only seen writing an audit record (check 16); whom the test reaches is not checked: the local editor has no address of their own.)
- not verified: Write an email: choose a template, recipients, subject, heading, body, optional button; one version per language; live preview on the right; test, send. (Checks 2 to 5, 17, 18. The optional button is not looked for in a received email; "To" is checked only for "Everyone who confirmed" (check 5), not the morning-only or weekly-only choices; the test send as above.)
- not verified: Add subscribers by hand: one address per line, choose edition and language, send a confirmation email or add as confirmed. (Checks 8 and 9. Choosing the edition and language is not checked; with "Send each a confirmation email" the new addresses are checked to be waiting for confirmation, not that the confirmation email arrives.)
- not verified: Delivery settings: one of three delivery methods (Cloudflare Email Sending, SMTP, Off), sender, send time and time zone, domain authentication check. (Checks 10, 11, 12, 15. The three methods are seen offered and SMTP and Off are run; Cloudflare Email Sending cannot run locally. "From name" and "From address" are only seen as approved labels (check 13).)
- not verified: Recent sends: one row per edition with sent to, delivered, failed, bounced, status. (Check 18 sees a table with the seven headings and seeded sends by name and state; checks 5 and 6 see a send and a held edition in it. The counts in each row are not compared with the deliveries.)
- not verified: Subscribers: four counts, look up one person by address, export or delete that person, export all. (Checks 7, 14 and 16 run look-up, exports and delete; check 18 sees the four counts' words in one row. The counts' values are not compared with the list.)
- not covered: Boards, components and live copies; "Read `design/README.md` first". (Sources for the writer. Checks 18 and 19 measure what can be measured of boards 49, 50, 52 and 24 and save pictures for a person.)
- not covered: Take colour, type size and spacing from the design system's tokens; do not hard-code values. (Enforced by `scripts/check-ui.ts` in `bun run check`, not by a check here.)
- not covered: The boards were never rendered and checked. Where a board and the design system's written description disagree, follow the design system and note it here. Data on the boards is sample data. (Instructions to the writer; the notes belong in the issue or PR.)
- not verified: Templates are React Email files in the repository, bundled at build time, so a self-hoster can add one and redeploy; the three edition emails use the same components. (Check 4 is a structure check: the four `.tsx` files in one folder of a package that depends on React Email, sharing a component file with the edition emails. Adding a template and redeploying is not run, and no build is inspected.)
- not verified: Strings exist in three languages; use the approved text in `design/strings/desk-mail.json`. (Check 13 looks for 81 strings word for word and 6 with their numbers as placeholders, in each language. Strings that show only in another state (domain check results and time, "Retrying N", the person's details, "Add N people", the next edition's day) and the notes `nxn`, `wn1`, `wn2`, `dln`, `a2d`, `an`, `pn`, whose text in the file carries remarks for the builder, are not looked for.)
- not covered: "Add as confirmed" has had legal review before launch. (A review by people; no check can see it.)
- not verified: `apps/web` never binds the private database. Looking up, exporting, deleting and adding subscribers are done by `apps/pipeline` behind the desk sign-in, and addresses never reach logs, metrics or the public export. (Check 14: the binding is a text check of `apps/web/wrangler.jsonc` and `apps/web/src`; that the pipeline does the work is seen only as the requests being refused without the sign-in; logs are local mode's output, metrics the content database; the public data export (#85) does not exist yet, so the public API and the content database it would be made from are read instead. The Cloudflare Workers are not run.)
- not verified: SMTP credentials and sender keys are secrets or config-file values; they are never stored in the settings table (#42). (Check 15 runs SMTP locally; sender keys of Cloudflare Email Sending, and Workers secrets, are not run.)
- not verified: When domain authentication fails, the page says which DNS record to add. (Check 10 asks a fake resolver through the `MAIL_DNS_URL` contract; real DNS, DKIM records, and the check on Cloudflare are not run.)
- not verified: All edition emails go out at the same moment, by the site's time zone. (Check 12 sees every morning and weekly reader get theirs in the one run after the send time, and none before it; "the same moment" is one run, not a measured instant.)
- not verified: Matches the boards at desktop and phone widths. (Check 18 measures what can be measured; the rest is judged by a person from the pictures it saves.)
- not verified: Correct in light and dark themes. (Check 19 measures contrast and theme; the pictures are for a person.)
- not covered: Depends on UI-36 (#139), UI-40 (#143), UI-54 (#157), #162. (History, not behaviour.)
- not covered: Related: #82. Showing and exporting addresses in the desk widens the service binding between `apps/web` and `apps/pipeline` beyond the subscription methods in the design. Record it as an ADR before building. (A document the writer adds; no check reads ADRs.)
- not verified: "Export all" here is a download for the editor and is separate from the public data export (#85), which never contains addresses. (Check 14 sees "Export the whole list as CSV" hold every address only when signed in, and no address in the public API or the content database; #85's export does not exist yet.)
- not covered: Definition of done: acceptance criteria met; `bun run check` passes; rule changes are tested; no invariant in `CLAUDE.md` is broken. (Process, run by the writer and review.)
