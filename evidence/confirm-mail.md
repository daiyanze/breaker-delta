# Evidence: confirm-mail

**pass** · 5 of 5 checks pass · head 62dafc3b · plan eee93c0 · lock 6db75513fc9e
2026-12-06T13:11:16.961Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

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

## Request

> # Request
> 
> The request, word for word (GitHub issue #81 of this repository, and the part of it left open by the merged PRs #425 and #429, quoted from their descriptions):
> 
> ---
> # [M4-08] Subscription flow
> 
> ## Summary
> Form, bot check, rate limit, double opt-in (the confirmation link is valid for 48 hours), one-click unsubscribe, and a tokened preferences link (daily, weekly, none). Pages: #145, #148, #149. The form is hidden when no delivery method is configured (#156).
> 
> ## Acceptance criteria
> - [ ] The site has no code path that can read an email address.
> - [ ] Unconfirmed addresses receive no digest.
> 
> ## Updated 2026-12-06
> From #87 (closed as covered by #150): the subscription form links to the privacy policy (/privacy).
> 
> ## Left open (from PR #425): "No email is sent. The form answers "sent", but there is no mail transport yet (#82). Where the confirm link would be handed to mail is marked in `apps/pipeline/src/core/subscribe/subscriptions.ts`."
> 
> ## Left open (from the review of PR #429): "turning mail on now shows a form that answers "check your email", but nothing sends the confirmation email yet (`subscriptions.ts` L265: "Here the confirm email would carry ..."; #82 is open), so no reader can be confirmed through the site and no edition reaches a new reader."
> ---

## Project tests: pass

`bun test`

## Passed

### 1-form-sends-confirm-email.mjs: pass

Before, at the lock (1):
```
FAIL: the form answered "sent" but no email reached reader-form-1-h3bf8r@example.org within 20 s (the SMTP server received 0 messages in all)
```
Now (0):
```
PASS: Posting the subscribe form with mail on sent one confirmation email to that address alone; its link opened the confirmed page on the site and stored the address as confirmed
```

### 2-emailed-link-valid-48-hours.mjs: pass

Before, at the lock (1):
```
FAIL: the form answered "sent" but no email reached reader-h47-1-oaxhog@example.org within 20 s (the SMTP server received 0 messages in all)
```
Now (0):
```
PASS: The emailed confirm link confirmed the address when opened 47 h after the post, and showed the expired page and left the address pending when opened 49 h after
```

### 3-send-again-mails-new-link.mjs: pass

Before, at the lock (1):
```
FAIL: the form answered "sent" but no email reached reader-again-1-wbc3f2@example.org within 20 s (the SMTP server received 0 messages in all)
```
Now (0):
```
PASS: After the emailed link expired, the expired page's "send again" mailed a new, different confirm link, and opening it confirmed the address
```

### 4-unconfirmed-no-edition.mjs: pass

Before, at the lock (1):
```
FAIL: the form answered "sent" but no email reached reader-yes-1-bpk094@example.org within 20 s (the SMTP server received 0 messages in all)
```
Now (0):
```
PASS: A reader confirmed through the emailed link got the morning edition on day 0 and day 1; an address that never opened its link got nothing in those runs
```

### 5-refused-posts-send-nothing.mjs: pass

Before, at the lock (1):
```
FAIL: the form answered "sent" but no email reached reader-human-1-rcalfv@example.org within 20 s (the SMTP server received 0 messages in all)
```
Now (0):
```
PASS: A reader's post was sent a confirmation email; a trap-field post, an instant post and a post over the rate limit sent none, also after the next pipeline run
```
