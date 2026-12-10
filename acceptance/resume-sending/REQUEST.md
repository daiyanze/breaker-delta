# Request: resume-sending (follow-up of #156)

The owner, word for word (two messages):

> issues 141 148 149 150 156 157，这个几个 UI issue 如果还没完成，请直接开工。你有 开 PR 和 合并 PR 的权限

> 看一下#435，CI没有通过。如果可以，帮我合并。然后接着把剩余的项目做完

The remaining item of #156 (desk Mail tab) that PR #435 did not build: the "Resume sending" action for a paused subscriber.

From the approved strings and the reviewed table, word for word:

- `design/strings/desk-mail.json`, note `pn` (en): "Delete asks once more before it acts, removes the address at once and writes a line to the history with the time but not the address. A paused address shows “Resume sending” instead of “No bounces”."
- `design/strings/reviewed-tables.zh.md`, row 订阅者：操作 (en / zh / ja): "Export this person’s data / Delete this person / Resume sending" / "导出这个人的数据 / 删除这个人 / 恢复发送" / "この人のデータを書き出す / この人を削除 / 送信を再開"
- Counts row: "paused after 3 bounces" (an address is paused, `stopped_at` set, after `mailBouncesToStop` bounces in a row).

From #156's acceptance criteria that apply to this action, word for word:
- "`apps/web` never binds the private database. Looking up, exporting, deleting and adding subscribers are done by `apps/pipeline` behind the desk sign-in, and addresses never reach logs, metrics or the public export."
- "Every action in this tab writes an audit record (#74)."
- "Strings exist in three languages"
- "Correct in light and dark themes." / "No horizontal scrollbar."
