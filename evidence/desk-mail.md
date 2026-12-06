# Evidence: desk-mail

**pass** · 20 of 20 checks pass · head 7a7a56c6 · plan 1427060 · lock 64f39caccba4
2026-12-06T13:04:40.045Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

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

## Request

> # Request: desk-mail (#156)
> 
> The owner, word for word:
> 
> > issues 141 148 149 150 156 157，这个几个 UI issue 如果还没完成，请直接开工。你有 开 PR 和 合并 PR 的权限
> 
> This sprint is issue #156. Its title and body, word for word:
> 
> # [UI-53] Desk Mail tab (#156)
> 
> ## Summary
> The sixth desk tab: see, hold and send email, and look after the list.
> 
> ## What to build
> Six blocks. Next edition: preview, send a test to yourself, hold. Write an email: choose a template, recipients, subject, heading, body, optional button; one version per language; live preview on the right; test, send. Add subscribers by hand: one address per line, choose edition and language, send a confirmation email or add as confirmed. Delivery settings: one of three delivery methods (Cloudflare Email Sending, SMTP, Off), sender, send time and time zone, domain authentication check. Recent sends: one row per edition with sent to, delivered, failed, bounced, status. Subscribers: four counts, look up one person by address, export or delete that person, export all.
> 
> ## Design
> - Boards: 49, 50, 52, 24. Files in [`design/boards/`](https://github.com/daiyanze/breaker-delta/tree/develop/design/boards): `DeskMail2.dc.html`, `EmailTpls2.dc.html`, `ComposerFields2.dc.html`, `Admin2.dc.html`. The index is in [`design/README.md`](https://github.com/daiyanze/breaker-delta/tree/develop/design/README.md).
> - Components: `design/system/components/DeskTabs/`, `design/system/components/EmailTemplate/`.
> - Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
> - Take colour, type size and spacing from the design system's tokens; do not hard-code values.
> - The boards were never rendered and checked. Where a board and the design system's written description disagree, follow the design system and note it here. Data on the boards is sample data. Read `design/README.md` first.
> 
> ## Acceptance criteria
> - [ ] Edition emails are still generated from data and cannot be hand-written.
> - [ ] A hand-written email must use a template; the template fixes layout, masthead, footer and unsubscribe link, and the author fills in words only.
> - [ ] The body supports bold, links and lists only.
> - [ ] Four templates ship: Notice, Correction, Announcement, Letter (layout on board 50, form fields on boards 49 and 52). Templates are React Email files in the repository, bundled at build time, so a self-hoster can add one and redeploy; the three edition emails use the same components.
> - [ ] Sending asks once more and shows the number of recipients; a language left empty falls back to English; the send is logged.
> - [ ] A held edition is skipped, not delayed, and is logged.
> - [ ] Deleting asks once more; afterwards history keeps the time but not the address.
> - [ ] At most 200 addresses per manual add; addresses already on the list are skipped.
> - [ ] "Add as confirmed" requires ticking "these people all asked to be added"; each address is marked as added by the desk with date and operator, and the first email says who added it.
> - [ ] When domain authentication fails, the page says which DNS record to add.
> - [ ] With delivery set to Off, the subscribe form on the public site is hidden.
> - [ ] All edition emails go out at the same moment, by the site's time zone. The time and the time zone are fields in Delivery settings; the defaults are 08:00 and Asia/Tokyo.
> - [ ] Strings exist in three languages; use the approved text in `design/strings/desk-mail.json`. Sample values in it (counts, times, addresses) are placeholders filled at run time; `design/strings/reviewed-tables.zh.md` marks them with `[ ]`.
> - [ ] "Add as confirmed" has had legal review before launch.
> - [ ] `apps/web` never binds the private database. Looking up, exporting, deleting and adding subscribers are done by `apps/pipeline` behind the desk sign-in, and addresses never reach logs, metrics or the public export.
> - [ ] SMTP credentials and sender keys are secrets or config-file values; they are never stored in the settings table (#42).
> - [ ] Every action in this tab writes an audit record (#74).
> - [ ] Choosing another template swaps only the fields shown on board 52; in the Correction template "We wrote" and "It should say" are required.
> - [ ] Matches the boards at desktop and phone widths.
> - [ ] Correct in light and dark themes.
> - [ ] No horizontal scrollbar.
> 
> ## Depends on
> - UI-36 (#139)
> - UI-40 (#143)
> - UI-54 (#157)
> - #162 for its data: build against the read contracts and fixtures. It does not need the pipeline or the database.
> 
> ## Related
> Related: #82. Showing and exporting addresses in the desk widens the service binding between `apps/web` and `apps/pipeline` beyond the subscription methods in the design. Record it as an ADR before building. "Export all" here is a download for the editor and is separate from the public data export (#85), which never contains addresses.
> 
> ## Definition of done
> - [ ] Acceptance criteria met
> - [ ] `bun run check` passes
> - [ ] Rule changes are tested
> - [ ] No invariant in `CLAUDE.md` is broken
> 
> ---
> _Generated by [Claude Code](https://claude.ai/code)_

## Project tests: pass

`bun test`

## Passed

### 1-editions-from-data.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: "The next edition" has nothing to write in, its preview is the edition made from the data ("text 12"), and "Write an email" offers only the four templates
```

### 10-domain-check-dns.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: with SPF and DMARC missing, "Domain check" names the TXT records to add (v=spf1; _dmarc with v=DMARC1); once they exist it says "SPF passes" and "DMARC passes"
```

### 11-off-hides-subscribe-form.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: "Off: no email, the subscribe form is hidden" saved in the desk hides the subscribe form on /, /about and /privacy; "An SMTP server" brings it back
```

### 12-send-time-and-zone.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: "Daily edition at" and "Time zone" default to 08:00 and Asia/Tokyo; set to 06:30 Europe/London, nothing went out at 05:50 London and every morning and weekly reader got theirs in the one run at 06:40
```

### 13-strings-three-languages.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: in English, Chinese and Japanese the Mail tab shows 81 approved strings word for word and 6 with their numbers filled in
```

### 14-addresses-stay-private.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: signed in, the Mail tab finds, exports, adds and deletes readers; the same 24 requests without the sign-in do none of it; no address is in the logs, the content database or the public API; apps/web binds only the content database
```

### 15-smtp-secrets-not-in-settings.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: with "An SMTP server" saved in the desk, no SMTP password is in the settings table, either database's files, the page or the logs
```

### 16-every-action-audited.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: each of the Mail tab's 12 actions wrote an audit record (The next edition: Send me a test; The next edition: Hold this edition; The next edition: Release; Write an email: Send me a test; Write an email: Send to N people; Add people by hand: Add N people; Delivery: Save delivery settings; Delivery: Check again; Subscribers: Find; Subscribers: Export this person’s data; Subscribers: Delete this person; Subscribers: Export the whole list as CSV), none with an address
```

### 17-template-fields.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: each template shows board 52's fields and only those, keeping "To", "Subject", the language tabs, the formatting bar, the preview and Send; the Correction is not sent while "We wrote" or "It should say" is empty, and is sent once both are filled
```

### 18-matches-boards.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: at 1440 and 390 pixels the Mail tab holds board 49's six blocks in order, 44px controls on screen, a dark selected tab, a framed next edition, a light preview beside (desktop) or below (phone) the form, templates and counts in rows and the sends table; pictures: /private/tmp/claude-501/s/672052284085/scratchpad/wt156/evidence/desk-mail/18-matches-boards.mjs/desk-mail-desktop.png, /private/tmp/claude-501/s/672052284085/scratchpad/wt156/evidence/desk-mail/18-matches-boards.mjs/desk-mail-desktop-correction.png, /private/tmp/claude-501/s/672052284085/scratchpad/wt156/evidence/desk-mail/18-matches-boards.mjs/desk-mail-phone.png, /private/tmp/claude-501/s/672052284085/scratchpad/wt156/evidence/desk-mail/18-matches-boards.mjs/desk-mail-phone-correction.png
```
![desk-mail-desktop-correction.png](desk-mail/18-matches-boards.mjs/desk-mail-desktop-correction.png)
![desk-mail-desktop.png](desk-mail/18-matches-boards.mjs/desk-mail-desktop.png)
![desk-mail-phone-correction.png](desk-mail/18-matches-boards.mjs/desk-mail-phone-correction.png)
![desk-mail-phone.png](desk-mail/18-matches-boards.mjs/desk-mail-phone.png)

### 19-themes.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: in light and dark themes the Mail tab follows the theme, every text meets AA contrast, every field stands out 3:1 and the email preview stays light; pictures: /private/tmp/claude-501/s/672052284085/scratchpad/wt156/evidence/desk-mail/19-themes.mjs/desk-mail-light-default.png, /private/tmp/claude-501/s/672052284085/scratchpad/wt156/evidence/desk-mail/19-themes.mjs/desk-mail-light-more.png, /private/tmp/claude-501/s/672052284085/scratchpad/wt156/evidence/desk-mail/19-themes.mjs/desk-mail-dark-default.png, /private/tmp/claude-501/s/672052284085/scratchpad/wt156/evidence/desk-mail/19-themes.mjs/desk-mail-dark-more.png
```
![desk-mail-dark-default.png](desk-mail/19-themes.mjs/desk-mail-dark-default.png)
![desk-mail-dark-more.png](desk-mail/19-themes.mjs/desk-mail-dark-more.png)
![desk-mail-light-default.png](desk-mail/19-themes.mjs/desk-mail-light-default.png)
![desk-mail-light-more.png](desk-mail/19-themes.mjs/desk-mail-light-more.png)

### 2-template-fixes-layout.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: a hand-written Notice arrives with the masthead above the author's words, the footer's working unsubscribe link below them, and none of the author's own layout (background, font, table, image)
```

### 20-no-horizontal-scroll.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: the Mail tab, with its content, in en, zh and ja, as it opens and with more shown, at 320, 390, 768, 1024 and 1440 pixels, never scrolls sideways, the page or anything in it
```

### 3-body-bold-links-lists.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: bold, a link and a list made with the formatting bar arrive as bold, a link and list items; headings, colour, an image and a script typed into the body do not take effect
```

### 4-four-templates.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: Notice, Correction, Announcement and Letter each preview in board 50's layout (masthead, their label, struck and bold correction, a letter without headline), and they are React Email files in one folder sharing components with the three edition emails
```

### 5-send-confirm-fallback-logged.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: "Send to N people" asked once more showing 5 recipients; the five confirmed readers got it (the Chinese one in English, the Japanese one in Japanese), the other two did not; "Recent sends" and the audit log record it
```

### 6-hold-skips.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: a held edition was skipped (nothing at 08:30 or later that day), the next morning's went out once to each reader, and the hold is in the audit log and in "Recent sends" as "Held by the desk"
```

### 7-delete-forgets-address.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: "Delete this person" asked once more, then removed the address from both databases; the history has a timed record of it without the address
```

### 8-add-limit-and-duplicates.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: one add of 201 addresses put 200 (at most 200) on the list; an add of 200 with 3 already on the list added the 197 others, marked as added by the desk, and skipped and listed the 3
```

### 9-add-as-confirmed.mjs: pass

Before, at the lock (1):
```
FAIL: the desk has no "Mail" tab (tabs: Settings, Verdicts, Topics, Corrections, Scans)
```
Now (0):
```
PASS: "Add as confirmed, without an email" added nobody until "Each of these people asked to be added" was ticked; then both were confirmed, marked as added by the desk with the date and the operator (this-machine), shown on the person's line, and their first email named the operator
```
