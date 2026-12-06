# Coverage: resume-sending (follow-up of #156)

Every check runs local mode as a self-hoster does (`bun apps/local/start.ts`,
fixture sources, fake model, no network) and drives the desk's Mail tab in a
headless browser; mail goes to a fake SMTP server on 127.0.0.1 (helper
`desk.mjs`, copied from `acceptance/desk-mail/`). A paused reader is seeded
into `private.sqlite` as the queue leaves one (`bounces_in_a_row` 3,
`stopped_at` set). What the checks rely on beyond the code as it is is
written at the end of `desk.mjs`: the action is a button named with the
reviewed table's words in each language.

Checks: 1 (a paused address shows "Resume sending", not "No bounces"),
2 (resumed, `stopped_at` is empty and the next email reaches the address),
3 (audit record), 4 (behind the sign-in, no address in logs, content
database or public API), 5 (three languages), 6 (light and dark, pictures),
7 (no horizontal scroll).

Sentences of the request that no check proves, or that a check cannot see
in full:

- not covered: issues 141 148 149 150 156 157，这个几个 UI issue 如果还没完成，请直接开工。你有 开 PR 和 合并 PR 的权限 (instructions to the writer about which issues to work on and its rights; nothing to run)
- not covered: 看一下#435，CI没有通过。如果可以，帮我合并。然后接着把剩余的项目做完 (PR #435's CI and merge are outside this sprint's work; "the remaining item" is this sprint, checks 1 to 7)
- not covered: Delete asks once more before it acts, removes the address at once and writes a line to the history with the time but not the address. (built and checked by the desk-mail sprint, its check 7; only the note's last sentence is this sprint's, check 1)
- not covered: Export this person’s data / Delete this person (the row's first two actions were built and checked by the desk-mail sprint; "Resume sending" is checked in three languages by check 5)
- not covered: Counts row: "paused after 3 bounces" (an address is paused, `stopped_at` set, after `mailBouncesToStop` bounces in a row). (Pausing is the queue's existing behaviour and is seeded, not run; the count of paused addresses on the page is not compared before and after "Resume sending".)
- not verified: `apps/web` never binds the private database. Looking up, exporting, deleting and adding subscribers are done by `apps/pipeline` behind the desk sign-in, and addresses never reach logs, metrics or the public export. (Check 4 does this for "Resume sending" in local mode: logs are local mode's output, metrics and the public export are what the content database and the public API hold; Cloudflare's logs and the deployed Workers are not seen. The other actions are the desk-mail sprint's check 14.)
- not verified: Correct in light and dark themes. (Check 6 measures contrast and visibility of the "Subscribers" block and the button; whether it looks right is for a person, from the pictures in `$ONUS_PICTURES`.)
