# Evidence: alerts

**fail** · 3 of 3 checks pass · head d3ed6fa6 · plan f791459 · lock 2131baad1d4b
2026-12-06T11:53:48.244Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: No run for more than two intervals; workflow failure; verdict waiting more than three days. (Checks 1 to 3 read each alert back from the run report, `GET /__report`. None sees an alert reach the owner by mail or an issue: the mail sender this depends on, M4-09 (#82), is not built, and a check cannot send mail or open an issue without the network.)
- not verified: Each of the three conditions, produced deliberately, triggers one alert. (Each check produces its condition in process, on a clock it moves, against an in-memory database and the check's own run steps, not on a running install's hourly schedule. "One alert" is checked as exactly one entry in the report's `alerts` list, read twice; nothing counts mails or issues sent.)
- not covered: Depends on M4-09 (the mail sender is not built; no check looks for it)
- not covered: `bun run check` passes (it passes today, so a check for it cannot fail first; onus verify runs it separately)
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken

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
> ## Definition of done
> - [ ] Acceptance criteria met
> - [ ] `bun run check` passes
> - [ ] Rule changes are tested
> - [ ] No invariant in `CLAUDE.md` is broken
> 
> Size: M (rough estimate). Owner: Can be implemented by Claude; the owner reviews and merges.

## Project tests: FAIL

`bun test` (SIGTERM)
```
bun test v1.4.2 (50a8a8387)
```

## Passed

### 1-no-run-two-intervals.sh: pass

Before, at the lock (1):
```
FAIL: the run report has no alerts list 1.5 intervals after the last run
```
Now (0):
```
PASS: no run for 3.5 intervals gives exactly one alert in /__report (none at 1.5 intervals, still one on a second read)
```

### 2-run-failure.sh: pass

Before, at the lock (1):
```
FAIL: the run report has no alerts list after a run whose step succeeded on retry
```
Now (0):
```
PASS: a failed run (slot 20261119T0600) gives exactly one alert naming it in /__report; a run that recovered on retry gives none
```

### 3-verdict-waiting.sh: pass

Before, at the lock (1):
```
FAIL: the run report has no alerts list two days after the proposal
```
Now (0):
```
PASS: a verdict waiting four days gives exactly one alert naming it in /__report; none at two days, none for a confirmed verdict
```
