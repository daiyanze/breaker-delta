# Request: desk-mail (#156)

The owner, word for word:

> issues 141 148 149 150 156 157，这个几个 UI issue 如果还没完成，请直接开工。你有 开 PR 和 合并 PR 的权限

This sprint is issue #156. Its title and body, word for word:

# [UI-53] Desk Mail tab (#156)

## Summary
The sixth desk tab: see, hold and send email, and look after the list.

## What to build
Six blocks. Next edition: preview, send a test to yourself, hold. Write an email: choose a template, recipients, subject, heading, body, optional button; one version per language; live preview on the right; test, send. Add subscribers by hand: one address per line, choose edition and language, send a confirmation email or add as confirmed. Delivery settings: one of three delivery methods (Cloudflare Email Sending, SMTP, Off), sender, send time and time zone, domain authentication check. Recent sends: one row per edition with sent to, delivered, failed, bounced, status. Subscribers: four counts, look up one person by address, export or delete that person, export all.

## Design
- Boards: 49, 50, 52, 24. Files in [`design/boards/`](https://github.com/daiyanze/breaker-delta/tree/develop/design/boards): `DeskMail2.dc.html`, `EmailTpls2.dc.html`, `ComposerFields2.dc.html`, `Admin2.dc.html`. The index is in [`design/README.md`](https://github.com/daiyanze/breaker-delta/tree/develop/design/README.md).
- Components: `design/system/components/DeskTabs/`, `design/system/components/EmailTemplate/`.
- Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
- Take colour, type size and spacing from the design system's tokens; do not hard-code values.
- The boards were never rendered and checked. Where a board and the design system's written description disagree, follow the design system and note it here. Data on the boards is sample data. Read `design/README.md` first.

## Acceptance criteria
- [ ] Edition emails are still generated from data and cannot be hand-written.
- [ ] A hand-written email must use a template; the template fixes layout, masthead, footer and unsubscribe link, and the author fills in words only.
- [ ] The body supports bold, links and lists only.
- [ ] Four templates ship: Notice, Correction, Announcement, Letter (layout on board 50, form fields on boards 49 and 52). Templates are React Email files in the repository, bundled at build time, so a self-hoster can add one and redeploy; the three edition emails use the same components.
- [ ] Sending asks once more and shows the number of recipients; a language left empty falls back to English; the send is logged.
- [ ] A held edition is skipped, not delayed, and is logged.
- [ ] Deleting asks once more; afterwards history keeps the time but not the address.
- [ ] At most 200 addresses per manual add; addresses already on the list are skipped.
- [ ] "Add as confirmed" requires ticking "these people all asked to be added"; each address is marked as added by the desk with date and operator, and the first email says who added it.
- [ ] When domain authentication fails, the page says which DNS record to add.
- [ ] With delivery set to Off, the subscribe form on the public site is hidden.
- [ ] All edition emails go out at the same moment, by the site's time zone. The time and the time zone are fields in Delivery settings; the defaults are 08:00 and Asia/Tokyo.
- [ ] Strings exist in three languages; use the approved text in `design/strings/desk-mail.json`. Sample values in it (counts, times, addresses) are placeholders filled at run time; `design/strings/reviewed-tables.zh.md` marks them with `[ ]`.
- [ ] "Add as confirmed" has had legal review before launch.
- [ ] `apps/web` never binds the private database. Looking up, exporting, deleting and adding subscribers are done by `apps/pipeline` behind the desk sign-in, and addresses never reach logs, metrics or the public export.
- [ ] SMTP credentials and sender keys are secrets or config-file values; they are never stored in the settings table (#42).
- [ ] Every action in this tab writes an audit record (#74).
- [ ] Choosing another template swaps only the fields shown on board 52; in the Correction template "We wrote" and "It should say" are required.
- [ ] Matches the boards at desktop and phone widths.
- [ ] Correct in light and dark themes.
- [ ] No horizontal scrollbar.

## Depends on
- UI-36 (#139)
- UI-40 (#143)
- UI-54 (#157)
- #162 for its data: build against the read contracts and fixtures. It does not need the pipeline or the database.

## Related
Related: #82. Showing and exporting addresses in the desk widens the service binding between `apps/web` and `apps/pipeline` beyond the subscription methods in the design. Record it as an ADR before building. "Export all" here is a download for the editor and is separate from the public data export (#85), which never contains addresses.

## Definition of done
- [ ] Acceptance criteria met
- [ ] `bun run check` passes
- [ ] Rule changes are tested
- [ ] No invariant in `CLAUDE.md` is broken

---
_Generated by [Claude Code](https://claude.ai/code)_
