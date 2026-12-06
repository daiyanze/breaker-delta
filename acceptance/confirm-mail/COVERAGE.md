# Coverage: confirm-mail (#81, the part left open by #425 and #429)

Every check runs local mode's pipeline and site in one process, wired as
`bun apps/local/start.ts` wires them, with mail turned on through the desk
(SMTP to a fake server on 127.0.0.1, secrets in the environment) and a clock
the check moves; it posts the footer's form as a browser with no script and
opens the links it finds in the mail the fake server received. The contract
the checks rely on is at the top of `harness.ts`; in short: the confirmation
email arrives within 20 s of the form's answer with no pipeline run between,
and its link is `<site>/confirm?token=` or `<site>/confirm/<t>`.

Checks: 1 the form sends the confirmation email and its link confirms;
2 the emailed link is valid for 48 hours; 3 "send again" mails a new link;
4 a reader confirmed by email gets the edition, an unconfirmed one nothing;
5 bot, instant and over-limit posts send no mail.

- not covered: The site has no code path that can read an email address. (Proved before this sprint by acceptance/subscribe check 1; it holds now, so no check here could fail before the work. Sending the email must stay in `apps/pipeline`; acceptance/subscription-emails check 9 and `check-deps` guard that `apps/web` never sends mail.)
- not verified: Unconfirmed addresses receive no digest. (Check 4 runs the local pipeline's morning edition over SMTP for three runs; the weekly edition and the Cloudflare adapter are not run.)
- not verified: Form, bot check, rate limit. (Check 5 proves only that what the bot check or the rate limit stops sends no email; a bot is stood in for by a filled trap field and an instant post; the form and the limits themselves were proved by acceptance/subscribe checks 7 and 8.)
- not verified: double opt-in (the confirmation link is valid for 48 hours). (Checks 1 to 3 open the emailed link at 47 and 49 hours on local mode with SMTP; the Cloudflare Email Sending transport and the Worker are not run.)
- not covered: one-click unsubscribe, and a tokened preferences link (daily, weekly, none). (Met before this sprint, acceptance/subscribe checks 5 and 6; the links in the edition email are acceptance/subscription-emails' and mail-delivery's.)
- not covered: Pages: #145, #148, #149. (Their look is those issues' checks; here only their forms and links are used.)
- not covered: The form is hidden when no delivery method is configured (#156). (Proved by acceptance/mail-delivery check 3; it holds now.)
- not covered: Updated 2026-12-06: the subscription form links to the privacy policy (/privacy). (Proved by acceptance/subscribe check 9; it holds now.)
- not verified: Left open (from PR #425): No email is sent. The form answers "sent", but there is no mail transport yet (#82). (Checks 1 to 5 see the email arrive over local mode's SMTP transport; a send through Cloudflare Email Sending from the Worker is not run.)
- not verified: Left open (from the review of PR #429): nothing sends the confirmation email yet, so no reader can be confirmed through the site and no edition reaches a new reader. (Checks 1 and 4 on local mode with SMTP only, as above.)
