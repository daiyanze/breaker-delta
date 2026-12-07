# Evidence: subscriber-retention

**pass** · 6 of 6 checks pass · head 7c90693e · plan 6419624 · lock fb52a229b7eb
2026-12-07T00:53:02.259Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not covered: The privacy page (/privacy, #150) says: 'Your email address stays until you unsubscribe. After that it is deleted within 30 days. An address that was never confirmed is deleted after 48 hours.' (The page's words are the reason for the request, not a change to it; no check reads the page.)
- not verified: It works in local mode and on Cloudflare, and does nothing where there is no private database. (Local mode is run for real by checks 1 to 4. The Cloudflare part, checks 5 and 6, runs the Worker's own cron handler and bindings, but on D1 and R2 stand-ins under Bun, not workerd, real D1 or a deployed `bd-private`.)
- not verified: Its record of a run gives counts only, never an address. (Check 4 reads local mode's run_steps, log, /__report and data files; on Cloudflare the Worker's logs are not read.)

## Request

> # Request
> 
> The request, word for word:
> 
> ---
> "The privacy page (/privacy, #150) says: 'Your email address stays until you unsubscribe. After that it is deleted within 30 days. An address that was never confirmed is deleted after 48 hours.' Make the pipeline do this: on every run, delete from the private database each subscriber that unsubscribed 30 or more days ago and each address still unconfirmed 48 hours or more after it was added. Confirmed subscribers are never deleted by it. The periods come from settings with defaults 48 hours and 30 days (invariant 9). It works in local mode and on Cloudflare, and does nothing where there is no private database. Its record of a run gives counts only, never an address."
> ---

## Project tests: pass

`bun test`

## Passed

### 1-local-run-deletes-due.mjs: pass

Before, at the lock (1):
```
FAIL: still there: an address unsubscribed exactly 30 days before the run; still there: an address unsubscribed 45 days before the run; still there: an address unconfirmed exactly 48 hours after it was added; still there: an address unconfirmed 10 days after it was added
```
Now (0):
```
PASS: Local mode with default settings: a run deleted addresses unsubscribed 30+ days and unconfirmed 48+ hours, kept those one minute short, and the next run deleted them once they were due
```

### 2-confirmed-never-deleted.mjs: pass

Before, at the lock (1):
```
FAIL: still there: an address unsubscribed 31 days before the runs; still there: an address unconfirmed for 3 days
```
Now (0):
```
PASS: Two local runs that deleted a 31-day unsubscribed and a 3-day unconfirmed address kept all five confirmed subscribers (form, desk, stopped by bounces, came back after unsubscribing, confirmed late)
```

### 3-periods-from-settings.mjs: pass

Before, at the lock (1):
```
FAIL: settings have 0 keys for the unconfirmed period (default 48, named for hours and pending/unconfirmed): none
```
Now (0):
```
PASS: Settings pendingDeleteHours (default 48) and unsubscribedDeleteDays (default 30), changed at the desk to 72/60 and then 24/7, decided which addresses the next local run deleted and which it kept
```

### 4-run-record-counts-only.mjs: pass

Before, at the lock (1):
```
FAIL: still there: reader-unsub-31d-1-ifjird (due); still there: reader-unsub-40d-2-r6zpyp (due); still there: reader-unsub-120d-3-y8h9l4 (due); still there: reader-pending-49h-4-dv6kzw (due); still there: reader-pending-100h-5-lhrh7t (due)
```
Now (0):
```
PASS: The run that deleted 3 unsubscribed and 2 unconfirmed addresses recorded them as counts in its "forget" step (0 in the next run); no address or local part was in run_steps, the log, /__report or any data file outside the private database
```

### 5-cloudflare-deletes-due.mjs: pass

Before, at the lock (1):
```
FAIL: after the Worker's cron run on PRIVATE_DB: still there: unsubscribed 30 days before; still there: unsubscribed 50 days before; still there: unconfirmed 48 hours after it was added; still there: unconfirmed 5 days after it was added
```
Now (0):
```
PASS: The Worker's cron run deleted from PRIVATE_DB the addresses unsubscribed 30+ days and unconfirmed 48+ hours, and kept the confirmed, 29-day and 47-hour ones
```

### 6-no-private-db-does-nothing.mjs: pass

Before, at the lock (1):
```
FAIL: with PRIVATE_DB bound, the same Worker's run: still there: unsubscribed 40 days before; still there: unconfirmed for 3 days
```
Now (0):
```
PASS: With no PRIVATE_DB the Worker's cron run finished with every step done; with PRIVATE_DB bound the same run deleted the due addresses and kept the confirmed one
```
