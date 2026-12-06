# Evidence: cf-mail

**pass** · 6 of 6 checks pass · head a7245e51 · plan 976db83 · lock a385dce640f3
2026-12-06T14:52:44.237Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not covered: token 改好了，重跑仍然有错误。把问题修正 (the failing `export` workflow run after the token change, `SQLiteError: incomplete input` in `scripts/data-export.ts`; open as PR #440, outside this sprint)
- not verified: 然后解决掉剩余 issue (for #82 only the agent part is checked: checks 1 to 5 run the built Workers in miniflare with a stand-in `send_email` binding, not Cloudflare Email Sending on a verified domain; #82's own criteria, a test message in the inbox and domain verification passing, need the owner's domain and mailbox and are not checked; other open issues are not checked)
- not verified: the owner's steps are documented (check 6 sees a docs/ file give the `send_email` binding snippet whose name works, the bd-private migrations command and the two secret names; not that it explains the sending domain's verification, nor the change to the protected deploy workflow that applies the private migrations, whose wording a writer chooses)
- not covered: Cloudflare Email Sending's later bounces (`message.bounced` events on a Queue): the queue consumer needs the owner's domain and is not part of the wiring

## Request

> token 改好了，重跑仍然有错误。把问题修正，然后解决掉剩余 issue

## Project tests: pass

`bun test`

## Passed

### 1-private-db-mail-step.mjs: pass

Before, at the lock (1):
```
FAIL: apps/pipeline/wrangler.jsonc binds no D1 database named bd-private; it binds ["bd-content"]
```
Now (0):
```
PASS: apps/pipeline/wrangler.jsonc binds bd-private as PRIVATE_DB with packages/private-db/migrations, previews do not; the built Worker's cron run (done) recorded the day's morning edition (2026-12-06, held) in bd-private through its mail step (done)
```

### 2-edition-reaches-reader.mjs: pass

Before, at the lock (1):
```
FAIL: apps/pipeline/wrangler.jsonc binds no D1 database named bd-private; it binds ["bd-content"]
```
Now (0):
```
PASS: one cron run of the built bd-pipeline sent the queued edition through the send_email binding: one message to the reader, from news-cf-mail@example.org, subject "No waves up this morning", HTML, text and List-Unsubscribe; bd-private records the delivery sent
```

### 3-alert-reaches-owner.mjs: pass

Before, at the lock (1):
```
FAIL: apps/pipeline/wrangler.jsonc binds no D1 database named bd-private; it binds ["bd-content"]
```
Now (0):
```
PASS: the built bd-pipeline's cron mailed the owner (ALERT_EMAIL) one "no run" alert naming slot 20261106T0000 through the send_email binding, recorded it in bd-private's alert_mails, and did not mail it again on the next run
```

### 4-subscribe-and-confirm.mjs: pass

Before, at the lock (1):
```
FAIL: apps/pipeline/wrangler.jsonc binds no D1 database named bd-private; it binds ["bd-content"]
```
Now (0):
```
PASS: through the built bd-web and bd-pipeline: the /privacy form's post answered "sent", bd-private stored the address pending, the send_email binding received one confirmation mail to it with no run in between, and its confirm link opened on bd-web (200) made the address confirmed
```

### 5-off-sends-nothing.mjs: pass

Before, at the lock (1):
```
FAIL: apps/pipeline/wrangler.jsonc binds no D1 database named bd-private; it binds ["bd-content"]
```
Now (0):
```
PASS: with no send_email binding, with mailDelivery off, and as a preview, the built bd-pipeline's cron run finished done with every step done and sent nothing: the queued edition stayed queued, no alert was mailed, bd-web's front page answered 200 and a subscribe post answered below 500 and stored no address
```

### 6-owner-steps-documented.mjs: pass

Before, at the lock (1):
```
FAIL: apps/pipeline/wrangler.jsonc binds no D1 database named bd-private; it binds ["bd-content"]
```
Now (0):
```
PASS: docs/deploy-cloudflare.md gives the send_email binding (EMAIL), the bd-private migrations command and the secrets ALERT_EMAIL and SUBSCRIBE_SECRET; bound under that name only, the built Worker mailed the due alert to the owner
```
