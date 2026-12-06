# Evidence: resume-sending

**pass** · 7 of 7 checks pass · head 7528077d · plan 808c16b · lock 2a32febcd2e8
2026-12-06T14:37:45.853Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not covered: issues 141 148 149 150 156 157，这个几个 UI issue 如果还没完成，请直接开工。你有 开 PR 和 合并 PR 的权限 (instructions to the writer about which issues to work on and its rights; nothing to run)
- not covered: 看一下#435，CI没有通过。如果可以，帮我合并。然后接着把剩余的项目做完 (PR #435's CI and merge are outside this sprint's work; "the remaining item" is this sprint, checks 1 to 7)
- not covered: Delete asks once more before it acts, removes the address at once and writes a line to the history with the time but not the address. (built and checked by the desk-mail sprint, its check 7; only the note's last sentence is this sprint's, check 1)
- not covered: Export this person’s data / Delete this person (the row's first two actions were built and checked by the desk-mail sprint; "Resume sending" is checked in three languages by check 5)
- not covered: Counts row: "paused after 3 bounces" (an address is paused, `stopped_at` set, after `mailBouncesToStop` bounces in a row). (Pausing is the queue's existing behaviour and is seeded, not run; the count of paused addresses on the page is not compared before and after "Resume sending".)
- not verified: `apps/web` never binds the private database. Looking up, exporting, deleting and adding subscribers are done by `apps/pipeline` behind the desk sign-in, and addresses never reach logs, metrics or the public export. (Check 4 does this for "Resume sending" in local mode: logs are local mode's output, metrics and the public export are what the content database and the public API hold; Cloudflare's logs and the deployed Workers are not seen. The other actions are the desk-mail sprint's check 14.)
- not verified: Correct in light and dark themes. (Check 6 measures contrast and visibility of the "Subscribers" block and the button; whether it looks right is for a person, from the pictures in `$ONUS_PICTURES`.)

## Request

> # Request: resume-sending (follow-up of #156)
> 
> The owner, word for word (two messages):
> 
> > issues 141 148 149 150 156 157，这个几个 UI issue 如果还没完成，请直接开工。你有 开 PR 和 合并 PR 的权限
> 
> > 看一下#435，CI没有通过。如果可以，帮我合并。然后接着把剩余的项目做完
> 
> The remaining item of #156 (desk Mail tab) that PR #435 did not build: the "Resume sending" action for a paused subscriber.
> 
> From the approved strings and the reviewed table, word for word:
> 
> - `design/strings/desk-mail.json`, note `pn` (en): "Delete asks once more before it acts, removes the address at once and writes a line to the history with the time but not the address. A paused address shows “Resume sending” instead of “No bounces”."
> - `design/strings/reviewed-tables.zh.md`, row 订阅者：操作 (en / zh / ja): "Export this person’s data / Delete this person / Resume sending" / "导出这个人的数据 / 删除这个人 / 恢复发送" / "この人のデータを書き出す / この人を削除 / 送信を再開"
> - Counts row: "paused after 3 bounces" (an address is paused, `stopped_at` set, after `mailBouncesToStop` bounces in a row).
> 
> From #156's acceptance criteria that apply to this action, word for word:
> - "`apps/web` never binds the private database. Looking up, exporting, deleting and adding subscribers are done by `apps/pipeline` behind the desk sign-in, and addresses never reach logs, metrics or the public export."
> - "Every action in this tab writes an audit record (#74)."
> - "Strings exist in three languages"
> - "Correct in light and dark themes." / "No horizontal scrollbar."

## Project tests: pass

`bun test`

## Passed

### 1-paused-shows-resume.mjs: pass

Before, at the lock (1):
```
FAIL: the paused reader shows no "Resume sending" button
```
Now (0):
```
PASS: found with "Find", the paused reader shows "Resume sending" and not "No bounces"; a reader with no bounces shows "No bounces" and a reader not paused shows no "Resume sending"
```

### 2-resume-restarts-sending.mjs: pass

Before, at the lock (1):
```
FAIL: the paused reader shows no "Resume sending" button
```
Now (0):
```
PASS: "Resume sending" emptied the reader's stopped_at and only theirs; the next Notice reached the resumed reader and not the one still paused
```

### 3-resume-audited.mjs: pass

Before, at the lock (1):
```
FAIL: the paused reader shows no "Resume sending" button
```
Now (0):
```
PASS: "Resume sending" resumed the reader and wrote 1 timed audit record(s), none holding the address
```

### 4-resume-behind-sign-in.mjs: pass

Before, at the lock (1):
```
FAIL: the paused reader shows no "Resume sending" button
```
Now (0):
```
PASS: signed in, "Resume sending" resumed the reader; its 4 request(s) without the sign-in resumed nobody; no address is in the logs, the content database or the public API; apps/web binds only the content database
```

### 5-strings-three-languages.mjs: pass

Before, at the lock (1):
```
FAIL: en: no "Resume sending" button; zh: no "恢复发送" button; ja: no "送信を再開" button
```
Now (0):
```
PASS: for a paused reader the desk shows "Resume sending", "恢复发送" and "送信を再開" in English, Chinese and Japanese, and no "No bounces" in any
```

### 6-themes.mjs: pass

Before, at the lock (1):
```
FAIL: "Resume sending" in light and dark themes:
- light, desktop: no "Resume sending" button
- light, phone: no "Resume sending" button
- dark, desktop: no "Resume sending" button
- dark, phone: no "Resume sending" button
```
Now (0):
```
PASS: in light and dark themes, at 1440 and 390 pixels, "Resume sending" shows and stands out, the page follows the theme and every text of "Subscribers" meets AA contrast; pictures: /private/tmp/claude-501/s/672052284085/scratchpad/wtres/evidence/resume-sending/6-themes.mjs/resume-sending-light-desktop.png, /private/tmp/claude-501/s/672052284085/scratchpad/wtres/evidence/resume-sending/6-themes.mjs/resume-sending-light-phone.png, /private/tmp/claude-501/s/672052284085/scratchpad/wtres/evidence/resume-sending/6-themes.mjs/resume-sending-dark-desktop.png, /private/tmp/claude-501/s/672052284085/scratchpad/wtres/evidence/resume-sending/6-themes.mjs/resume-sending-dark-phone.png
```
![resume-sending-dark-desktop.png](resume-sending/6-themes.mjs/resume-sending-dark-desktop.png)
![resume-sending-dark-phone.png](resume-sending/6-themes.mjs/resume-sending-dark-phone.png)
![resume-sending-light-desktop.png](resume-sending/6-themes.mjs/resume-sending-light-desktop.png)
![resume-sending-light-phone.png](resume-sending/6-themes.mjs/resume-sending-light-phone.png)

### 7-no-horizontal-scroll.mjs: pass

Before, at the lock (1):
```
FAIL: with "Resume sending" showing, the Mail tab scrolls sideways:
- en: no "Resume sending" button
- zh: no "恢复发送" button
- ja: no "送信を再開" button
```
Now (0):
```
PASS: with a paused reader found and "Resume sending" showing, in en, zh and ja, at 320, 390, 768, 1024 and 1440 pixels, the Mail tab never scrolls sideways and the button stays inside the window
```
