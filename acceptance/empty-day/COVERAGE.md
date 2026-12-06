# Coverage: empty-day (#83, the part PR #429 left open)

Check 1 runs the pipeline's local adapter in process (`startPipeline`, fake
model, BD_SETUP=skip) with a clock the check moves and a fake SMTP server on
127.0.0.1, through `mail.ts` and `smtp.ts`: copies of the helpers of
`acceptance/mail-delivery`, except that the sources answer through a stub of
`fetch` the check switches between "every URL is a 404" (no echo, so no wave:
a day with no content) and the recorded fixtures (waves form). No network.

"A day with no content" is read as: no wave up in the edition (what the
renderer now sends as its "no waves" edition). For the weekly edition it is a
Monday after a week with no wave at all.

- not covered: A daily and a weekly edition, built with React Email; content and layout are specified in #143. (Built and merged by PR #429 and #143; not the open part.)
- not covered: Both go out at one moment by the site's time zone (a setting; default 08:00, Asia/Tokyo); each subscriber chooses daily or weekly (#149). (Proved by `acceptance/mail-delivery` checks 6 and 9; not the open part.)
- not covered: No model call. (Not the open part; the mail step makes none.)
- not covered: Sent in each subscriber's language. (Built by PR #429; not the open part. Check 1 has a Japanese weekly reader but does not read the language of what is sent.)
- not covered: Unverified summaries are excluded. (Built by PR #429 through the read queries; not the open part.)
- not verified: Nothing is sent on a day with no content. (Check 1 proves it when no wave is up and none formed that week. A day with no wave but with a verdict due, a week with waves but an empty Monday, and the Cloudflare adapter are not run.)
- not covered: The editions' content comes from the existing renderers (`mail.ts`, #143). (A note on how PR #429 was built, not behaviour.)
