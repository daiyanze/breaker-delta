# Evidence: empty-day

**pass** · 1 of 1 checks pass · head 856953e9 · plan 4760f05 · lock 3e9ca33da758
2026-12-06T13:00:15.030Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not covered: A daily and a weekly edition, built with React Email; content and layout are specified in #143. (Built and merged by PR #429 and #143; not the open part.)
- not covered: Both go out at one moment by the site's time zone (a setting; default 08:00, Asia/Tokyo); each subscriber chooses daily or weekly (#149). (Proved by `acceptance/mail-delivery` checks 6 and 9; not the open part.)
- not covered: No model call. (Not the open part; the mail step makes none.)
- not covered: Sent in each subscriber's language. (Built by PR #429; not the open part. Check 1 has a Japanese weekly reader but does not read the language of what is sent.)
- not covered: Unverified summaries are excluded. (Built by PR #429 through the read queries; not the open part.)
- not verified: Nothing is sent on a day with no content. (Check 1 proves it when no wave is up and none formed that week. A day with no wave but with a verdict due, a week with waves but an empty Monday, and the Cloudflare adapter are not run.)
- not covered: The editions' content comes from the existing renderers (`mail.ts`, #143). (A note on how PR #429 was built, not behaviour.)

## Request

> # Request
> 
> GitHub issue #83 of this repository, and the part of it left open by the
> merged PR #429, quoted from its description, word for word:
> 
> ---
> # [M4-10] DigestWorkflow and email template
> 
> ## Summary
> A daily and a weekly edition, built with React Email; content and layout are specified in #143. Both go out at one moment by the site's time zone (a setting; default 08:00, Asia/Tokyo); each subscriber chooses daily or weekly (#149). No model call.
> 
> ## Acceptance criteria
> - [ ] Sent in each subscriber's language.
> - [ ] Unverified summaries are excluded.
> - [ ] Nothing is sent on a day with no content.
> 
> ## Left open (from PR #429): "The editions' content comes from the existing renderers (`mail.ts`, #143). "Nothing is sent on a day with no content" (#83) is not built: an empty day sends the renderer's "no waves" edition."
> ---

## Project tests: pass

`bun test`

## Passed

### 1-nothing-on-empty-day.mjs: pass

Before, at the lock (1):
```
FAIL: 3 email(s) went out on days with no content (sun-0830: Subject: No waves up this morning; mon-0830: Subject: =?UTF-8?B?5LuK6YCx44Gu5rW377ya56uL44Gj44Gf5rOi44GvIDAg5pys?=; mon-0830: Subject: No waves up this morning)
```
Now (0):
```
On days with no content (no waves) neither the daily nor the weekly reader got any email; once waves formed the daily reader got Tuesday's edition and the weekly reader the next Monday's (fake SMTP server)
```
