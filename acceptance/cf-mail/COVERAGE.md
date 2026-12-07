# Coverage: cf-mail (the agent part of #82: the Cloudflare wiring of the mail stack)

Checks 1 to 6 build both Workers with `wrangler deploy --dry-run` (CI's
`cloudflare` job commands) and run them in the Workers runtime (miniflare,
no account, no network) with the bindings their own wrangler.jsonc names.
The `send_email` binding is a stand-in Worker with the binding's `send()`
shape (`cf.ts` says what the checks rely on: the settings that turn mail
on, the secrets `ALERT_EMAIL` and `SUBSCRIBE_SECRET`, the binding names).

- not covered: token 改好了，重跑仍然有错误。把问题修正 (the failing `export` workflow run after the token change, `SQLiteError: incomplete input` in `scripts/data-export.ts`; open as PR #440, outside this sprint)
- not verified: 然后解决掉剩余 issue (for #82 only the agent part is checked: checks 1 to 5 run the built Workers in miniflare with a stand-in `send_email` binding, not Cloudflare Email Sending on a verified domain; #82's own criteria, a test message in the inbox and domain verification passing, need the owner's domain and mailbox and are not checked; other open issues are not checked)
- not verified: the owner's steps are documented (check 6 sees a docs/ file give the `send_email` binding snippet whose name works, the bd-private migrations command and the two secret names; not that it explains the sending domain's verification, nor the change to the protected deploy workflow that applies the private migrations, whose wording a writer chooses)
- not covered: Cloudflare Email Sending's later bounces (`message.bounced` events on a Queue): the queue consumer needs the owner's domain and is not part of the wiring
