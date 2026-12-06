# Evidence: mail-delivery

**pass** · 9 of 9 checks pass · head a30006f9 · plan b8f264a · lock e26ec8b3fdb3
2026-12-06T11:33:31.609Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: a generic SMTP implementation of the sender interface next to Cloudflare Email Sending. (The SMTP side is run against a fake server in every check; "next to Cloudflare Email Sending" and the sender interface's shape are not checked, and no Cloudflare transport is run.)
- not verified: a send queue that sends in batches and retries failures. (Check 8 proves retries of a 451 by later runs; batching, its size and pacing are not checked.)
- not verified: storing preferences (daily, weekly, language) and bounce records in the private database (#18). (Daily and weekly are used by check 9 and bounces read back by checks 4 and 5; that each message is written in the reader's language is not checked.)
- not verified: Changing the delivery method needs no migration of the list. (Check 2 switches Off, SMTP, Off and a second SMTP server; a switch to Cloudflare Email Sending cannot run locally.)
- not verified: With no delivery method configured the whole mail feature is off. (Check 3 sees the form and the subscribe post, check 7 the sending; the desk's Mail tab (#156) does not exist yet and is not checked.)
- not verified: The result of every send can be read by the Recent sends block in UI-53 (#156). (Check 4 reads the `sends` and `deliveries` rows the block is to read, for an edition; the block itself and hand-written emails (#156) do not exist yet.)
- not verified: An address that bounces 3 times in a row stops receiving mail. (Check 5 uses synchronous SMTP refusals; bounces reported later, by a bounce email or by Cloudflare's reporting, are not run.)
- not covered: Cloudflare Email Sending is in beta: check its documentation for how bounces are reported before building on it. (A step of the writer's work, read in the PR; no check can see it.)
- not verified: Send time, time zone and delivery method are settings (defaults: 08:00, Asia/Tokyo); credentials are secrets and stay out of the settings table. (Check 6 runs locally with the secrets in the environment; the Worker's secrets on Cloudflare are not run.)
- not verified: Sending runs in `apps/pipeline` as a step of the step runner (#83; no Cloudflare Workflows, ADR 0018); a local install can send mail only when the user configures SMTP, and is Off by default. (Check 7 runs the local adapter; the Cloudflare adapter's cron is not run, and "no Cloudflare Workflows" is a text search.)
- not covered: Design: board 49, `DeskMail2.dc.html`; live copies. (The Mail tab's look is #156's.)
- not covered: Depends on, Related, and the 2026-11-23 update. (History, not behaviour.)
- not covered: Definition of done: `bun run check` passes; rule changes are tested; no invariant in `CLAUDE.md` is broken. (Process, run by the writer and review.)

## Request

> # Request
> 
> The owner, word for word:
> 
> > issues 141 148 149 150 156 157，这个几个 UI issue 如果还没完成，请直接开工。你有 开 PR 和 合并 PR 的权限
> 
> This sprint is issue #157. Its title and body, word for word:
> 
> # [UI-54] Mail delivery: second transport, send queue and bounces (backend) (#157)
> 
> ## Summary
> Backend work the Mail tab (UI-53 (#156)) depends on. Scoped to what the existing mail issues do not cover.
> 
> ## What to build
> Already covered elsewhere, not repeated here: the sender interface and the default provider (#82), the subscriber and send-record tables (#18), the subscribe, confirm and unsubscribe flow (#81), and the daily digest (#83). This issue adds: a generic SMTP implementation of the sender interface next to Cloudflare Email Sending; an Off setting; a send queue that sends in batches and retries failures; the weekly edition's schedule; storing preferences (daily, weekly, language) and bounce records in the private database (#18); automatically stopping an address after 3 bounces in a row.
> 
> ## Design
> - Boards: 49. Files in [`design/boards/`](https://github.com/daiyanze/breaker-delta/tree/develop/design/boards): `DeskMail2.dc.html`. The index is in [`design/README.md`](https://github.com/daiyanze/breaker-delta/tree/develop/design/README.md).
> - Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
> 
> ## Acceptance criteria
> - [ ] The same edition is never sent twice to the same person.
> - [ ] Changing the delivery method needs no migration of the list.
> - [ ] With no delivery method configured the whole mail feature is off.
> - [ ] The result of every send can be read by the Recent sends block in UI-53 (#156).
> - [ ] An address that bounces 3 times in a row stops receiving mail.
> - [ ] Cloudflare Email Sending is in beta: check its documentation for how bounces are reported before building on it.
> - [ ] Send time, time zone and delivery method are settings (defaults: 08:00, Asia/Tokyo); credentials are secrets and stay out of the settings table.
> - [ ] Sending runs in `apps/pipeline` as a step of the step runner (#83; no Cloudflare Workflows, ADR 0018); a local install can send mail only when the user configures SMTP, and is Off by default.
> 
> ## Depends on
> - M1-02 (#18, done): the subscriber and send-record tables.
> - M4-08 (#81): the subscribe, confirm and unsubscribe flow.
> - M4-09 (#82): the sender interface and the default provider.
> - M4-10 (#83): the daily digest that this issue extends.
> 
> ## Related
> Related: #82, #18, #81, #83.
> 
> ## Definition of done
> - [ ] Acceptance criteria met
> - [ ] `bun run check` passes
> - [ ] Rule changes are tested
> - [ ] No invariant in `CLAUDE.md` is broken
> 
> ## Updated 2026-11-23
> Depends on now lists #18, #81, #82 and #83, which this issue builds on (it said None). The wording about a DigestWorkflow is replaced: ADR 0018 removed Cloudflare Workflows, and sending is a step of the step runner.
> 
> 
> ---
> _Generated by [Claude Code](https://claude.ai/code)_

## Project tests: pass

`bun test`

## Passed

### 1-never-twice.mjs: pass

Before, at the lock (1):
```
FAIL: there is no delivery-method setting (a setting whose default is "off" and takes "smtp")
```
Now (0):
```
Over a send cut off halfway, later runs the same day and a restart, each of 4 readers got day 0's edition once, and day 1's once more (fake SMTP server)
```

### 2-switch-no-migration.mjs: pass

Before, at the lock (1):
```
FAIL: there is no delivery-method setting (a setting whose default is "off" and takes "smtp")
```
Now (0):
```
Off -> SMTP -> Off -> another SMTP server: each switch reached all 3 readers with no migration and no change to the list's rows or tables
```

### 3-off-hides-feature.mjs: pass

Before, at the lock (1):
```
FAIL: there is no delivery-method setting (a setting whose default is "off" and takes "smtp")
```
Now (0):
```
Off (fresh install, and set back): no subscribe form on any page and a post stores nothing; with SMTP configured the form is shown and stores the address
```

### 4-recent-sends-results.mjs: pass

Before, at the lock (1):
```
FAIL: there is no delivery-method setting (a setting whose default is "off" and takes "smtp")
```
Now (0):
```
After a real send, the morning edition has one sends row and one deliveries row per reader: sent, bounced (550), failed (451, with attempts and a short error, no address)
```

### 5-three-bounces-stop.mjs: pass

Before, at the lock (1):
```
FAIL: there is no delivery-method setting (a setting whose default is "off" and takes "smtp")
```
Now (0):
```
An address refused (550) 3 days in a row is stopped and offered no more editions; one with 2 bounces, a delivery and 1 bounce still is
```

### 6-settings-and-secrets.mjs: pass

Before, at the lock (1):
```
FAIL: no delivery-method setting: none whose default is "off" and which takes "smtp"
```
Now (0):
```
Delivery method (mailDelivery, default off), send time 08:00 and Asia/Tokyo are settings that decide when mail goes out (moved to 10:00 UTC by the desk); the SMTP password came from the secrets and is in no stored file
```

### 7-send-step-off-by-default.mjs: pass

Before, at the lock (1):
```
FAIL: there is no delivery-method setting (a setting whose default is "off" and takes "smtp")
```
Now (0):
```
Off by default: no SMTP offer from a fresh install; with SMTP set, the run's step "mail" in run_steps sent the edition; no Cloudflare Workflow
```

### 8-retries-failures.mjs: pass

Before, at the lock (1):
```
FAIL: there is no delivery-method setting (a setting whose default is "off" and takes "smtp")
```
Now (0):
```
A delivery refused for now (451) is failed, retried by a later run and then sent once (attempts >= 2)
```

### 9-weekly-on-monday.mjs: pass

Before, at the lock (1):
```
FAIL: there is no delivery-method setting (a setting whose default is "off" and takes "smtp")
```
Now (0):
```
The weekly reader got one edition, on Monday at 08:30 Tokyo; the daily reader one each day
```
