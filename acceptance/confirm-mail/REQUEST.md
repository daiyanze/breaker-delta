# Request

The request, word for word (GitHub issue #81 of this repository, and the part of it left open by the merged PRs #425 and #429, quoted from their descriptions):

---
# [M4-08] Subscription flow

## Summary
Form, bot check, rate limit, double opt-in (the confirmation link is valid for 48 hours), one-click unsubscribe, and a tokened preferences link (daily, weekly, none). Pages: #145, #148, #149. The form is hidden when no delivery method is configured (#156).

## Acceptance criteria
- [ ] The site has no code path that can read an email address.
- [ ] Unconfirmed addresses receive no digest.

## Updated 2026-12-06
From #87 (closed as covered by #150): the subscription form links to the privacy policy (/privacy).

## Left open (from PR #425): "No email is sent. The form answers "sent", but there is no mail transport yet (#82). Where the confirm link would be handed to mail is marked in `apps/pipeline/src/core/subscribe/subscriptions.ts`."

## Left open (from the review of PR #429): "turning mail on now shows a form that answers "check your email", but nothing sends the confirmation email yet (`subscriptions.ts` L265: "Here the confirm email would carry ..."; #82 is open), so no reader can be confirmed through the site and no edition reaches a new reader."
---
