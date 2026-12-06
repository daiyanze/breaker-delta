# Request

GitHub issue #83 of this repository, and the part of it left open by the
merged PR #429, quoted from its description, word for word:

---
# [M4-10] DigestWorkflow and email template

## Summary
A daily and a weekly edition, built with React Email; content and layout are specified in #143. Both go out at one moment by the site's time zone (a setting; default 08:00, Asia/Tokyo); each subscriber chooses daily or weekly (#149). No model call.

## Acceptance criteria
- [ ] Sent in each subscriber's language.
- [ ] Unverified summaries are excluded.
- [ ] Nothing is sent on a day with no content.

## Left open (from PR #429): "The editions' content comes from the existing renderers (`mail.ts`, #143). "Nothing is sent on a day with no content" (#83) is not built: an empty day sends the renderer's "no waves" edition."
---
