# Evidence: alert-mail

**pass** · 3 of 3 checks pass · head 8a4e99c6 · plan 42077bf · lock 6d2392a5b7c2
2026-12-06T12:57:40.341Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: No run for more than two intervals; workflow failure; verdict waiting more than three days. (Each condition is produced in process on local mode with SMTP; the Cloudflare adapter, its cron and Cloudflare Email Sending are not run. For "no run", the pipeline is stopped through the gap and the alert is looked for once it runs again; an alert sent while nothing of the pipeline runs at all, by an outside watchdog, cannot be seen.)
- not verified: Each of the three conditions, produced deliberately, triggers one alert. ("One alert" is one message to the owner's address over SMTP, counted over the runs that follow while the condition holds or just after; an alert by another channel (an issue, a desk notice) or to an owner's address read from a place `pipe.ts` does not fill is not seen. Only check 2 looks at what the mail says: that it names the failed step.)
- not covered: Depends on M4-09 (history; the sender of PR #429 is used by every check, not checked on its own)
- not covered: Left open (from PR #430 ...) ... PR #429 is now merged. (context; checks 1 to 3 are its proof)

## Request

> # [M4-11] Alerts
> 
> ## Summary
> No run for more than two intervals; workflow failure; verdict waiting more than three days.
> 
> ## Acceptance criteria
> - [ ] Each of the three conditions, produced deliberately, triggers one alert.
> 
> ## Depends on
> M4-09
> 
> ## Left open (from PR #430, which put the alerts in the run report `/__report`): "No alert reaches anyone by itself yet. An alert is an entry in `/__report`, which the owner (or a scheduled job) has to read. Mail to the owner waits on the sender (#157 / PR #429, #82)." PR #429 (the mail sender: SMTP transport, send queue, mail step) is now merged.

## Project tests: pass

`bun test`

## Passed

### 1-no-run-mails-owner.mjs: pass

Before, at the lock (1):
```
FAIL: 3.5 intervals with no run, then the pipeline back: no alert mail reached the owner (messages the fake SMTP server accepted: 0)
```
Now (0):
```
PASS: no run for 3.5 intervals gives the owner exactly one alert mail over SMTP (none while runs were hourly, still one after two more runs)
```

### 2-run-failure-mails-owner.mjs: pass

Before, at the lock (1):
```
FAIL: a run that ended failed sent no alert mail to the owner (messages the fake SMTP server accepted: 0)
```
Now (0):
```
PASS: one failed run (step sources) gives the owner exactly one alert mail over SMTP naming the step (none for the run before, still one after two runs that finished)
```

### 3-verdict-waiting-mails-owner.mjs: pass

Before, at the lock (1):
```
FAIL: a verdict waiting four to six days sent no alert mail to the owner (messages the fake SMTP server accepted: 0)
```
Now (0):
```
PASS: a verdict waiting more than three days gives the owner exactly one alert mail over SMTP (none before three days or for a confirmed verdict, still one over three daily runs)
```
