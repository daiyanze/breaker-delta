# Evidence: m6-01a-simulated-14-days

**fail** · 5 of 5 checks pass · head 56e02aeb · plan faeaf45 · lock 4226239eb80f
2026-12-06T03:06:18.404Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: At least one topic becomes a wave and registers a prediction with its hash, in the same transaction. (Check 2 sees the rows: the prediction names the summary of the `wave_formed` event and was registered at its instant, in its run. A transaction leaves no trace in the rows, so it is not seen itself.)
- not verified: Nothing is fetched and no hosted model is called. (Check 5 points every proxy variable at a local listener and clears model keys; a request made with `fetch` would show. A raw socket that ignores the proxy variables would not.)
- not covered: Prove the 14-day behaviour quickly instead of waiting 14 real days.
- not covered: Drive the pipeline's `tick()` with a fake clock (time is already a parameter in the core) through 14 days of slots at the default interval, against a fresh local database, with recorded fixture sources and the fake model from M1. (The checks see the runs, slots and rows such a drive leaves; they do not see that `tick()` itself was called or that the model was the fake one.)
- not covered: The simulation runs in `bun test` (or one script) in under five minutes and leaves no file behind. — the `bun test` form: check 5 times the one script, not a test.
- not covered: None (#54 is not needed: this runs locally).
- not covered: Size: M (rough estimate). Owner: Can be implemented by Claude; the owner reviews and merges.
- not covered: Owner's decision (2026-12-06): the launch gate's "14 consecutive days on schedule" is verified by this simulation; the real 14-day observation on the official instance is deferred until after M6.

## Request

> # [M6-01a] Simulated 14-day run
> 
> ## Summary
> Prove the 14-day behaviour quickly instead of waiting 14 real days. Drive the pipeline's `tick()` with a fake clock (time is already a parameter in the core) through 14 days of slots at the default interval, against a fresh local database, with recorded fixture sources and the fake model from M1. Nothing is fetched and no hosted model is called.
> 
> ## Acceptance criteria
> - [ ] Every slot of the 14 simulated days has a finished run; a run stopped midway resumes from `run_steps`.
> - [ ] At least one topic becomes a wave and registers a prediction with its hash, in the same transaction.
> - [ ] The prediction's 14-day review comes due inside the simulation, a verdict is confirmed through the desk action, and it shows on the track record page.
> - [ ] Waves decay and at least one goes flat; the changes list shows the seven change types that the fixtures can produce.
> - [ ] The simulation runs in `bun test` (or one script) in under five minutes and leaves no file behind.
> 
> ## Depends on
> None (#54 is not needed: this runs locally).
> 
> Size: M (rough estimate). Owner: Can be implemented by Claude; the owner reviews and merges.
> 
> Owner's decision (2026-12-06): the launch gate's "14 consecutive days on schedule" is verified by this simulation; the real 14-day observation on the official instance is deferred until after M6.
> 
> 🤖 Generated with [Claude Code](https://claude.com/claude-code)

## Project tests: FAIL

`bun test` (SIGTERM)
```
bun test v1.4.2 (50a8a8387)
```

## Passed

### 1-every-slot-finished-and-resumes.mjs: pass

Before, at the lock (1):
```
FAIL: the simulation's entry point scripts/simulate.ts does not exist
```
Now (0):
```
PASS: 337 contiguous slots (20261117T0300..20261201T0300, 14 days at 60 min) each have a done run with all 15 steps; slot 20261118T0900, stopped after compute, resumed without repeating 5 finished steps (10 s)
```

### 2-wave-registers-prediction.mjs: pass

Before, at the lock (1):
```
FAIL: the simulation's entry point scripts/simulate.ts does not exist
```
Now (0):
```
PASS: 2 topics became waves; each registered one prediction whose hash is the SHA-256 of its criterion, with the wave_formed event's summary and instant
```

### 3-verdict-confirmed-on-record.mjs: pass

Before, at the lock (1):
```
FAIL: the simulation's entry point scripts/simulate.ts does not exist
```
Now (0):
```
PASS: a prediction due 14 days after registering came due inside the simulation, its proposed "partial" was confirmed through the desk action (audit row and verdict change), and /record shows /topic/text-12 stamped ["Partial"]
```

### 4-decay-flat-seven-changes.mjs: pass

Before, at the lock (1):
```
FAIL: the simulation's entry point scripts/simulate.ts does not exist
```
Now (0):
```
PASS: topic t36315ec9ccd14ac790c3468d decayed 101.7 -> 93.3 over three runs without new echoes; topic t36315ec9ccd14ac790c3468d went flat in 20261124T0400; /changes shows all seven types (New wave: 2, Rising fast: 1, Summary updated: 1, Correction: 1, Withdrawn: 1, Verdict in: 2, Went flat: 2)
```

### 5-one-script-fast-no-files.mjs: pass

Before, at the lock (1):
```
FAIL: the simulation's entry point scripts/simulate.ts does not exist
```
Now (0):
```
PASS: one script (bun scripts/simulate.ts) finished in 8.3 s with exit 0, left no file in the repository or its temporary folder, and made no outbound request
```
