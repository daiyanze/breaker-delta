# Evidence: launch-gate

**pass** · 4 of 4 checks pass · head 45d83756 · plan 2f4ce11 · lock d8d2d2691473
2026-12-06T11:44:37.539Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: local mode on three platforms (#92). (Check 3 reads the quickstart workflow's three runners and the pass recorded in `docs/spikes/m5-platforms.md`; the CI run on GitHub-hosted Linux, macOS and Windows runners cannot be run without network.)
- not verified: front page and About page approved (#66). (Check 4 sees both pages served and saves pictures, and requires the record to cite #66 or #400; the owner's approval itself is a person's act no check can see.)
- not verified: 14 consecutive days on schedule; confirmed verdicts on the track record. (Checks 1 and 2 prove them on the simulated run, as the owner decided; the real instance's 14 days are M7-01, #392, after M6.)
- not covered: drills done; subscription working; export healthy. (Deferred by the owner past M6, #88, #81, #85; no longer gate conditions. No check requires the record to mention them.)
- not covered: The UI calls the front page the landing page: "There is no separate landing page in the UI design (#66)." (No separate check; check 4 reads `/`.)
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken

## Request

> # [M6-01] Check the launch gate
> 
> ## Summary
> 14 consecutive days on schedule, confirmed verdicts on the track record, local mode on three platforms, drills done, front page, About page and subscription working, export healthy.
> 
> ## Acceptance criteria
> - [ ] All six conditions are met and recorded.
> 
> ## Depends on
> M2 to M5
> 
> ## Definition of done
> - [ ] Acceptance criteria met
> - [ ] `bun run check` passes
> - [ ] Rule changes are tested
> - [ ] No invariant in `CLAUDE.md` is broken
> 
> Size: S (rough estimate). Owner: Owner (needs a human: accounts, secrets, decisions or confirmation).
> 
> ## Updated 2026-11-21
> There is no separate landing page in the UI design (#66).
> 
> ## Updated 2026-12-06
> Relabelled `owner:agent-ok`: the agent checks each condition with counts only (ADR 0019 readable columns) and records the result. Conditions changed by the owner's deferrals (2026-12-05 and 2026-12-06): subscription (#81), drills (#88) and export (#85) are after M6 and are no longer gate conditions. The gate is: 14 consecutive days on schedule, confirmed verdicts on the track record, local mode on three platforms (#92), front page and About page approved (#66).
> 
> ## Updated 2026-12-06 (later)
> Owner's decision: "14 consecutive days on schedule" and "confirmed verdicts on the track record" are verified before launch by the simulated 14-day run (M6-01a); the real observation is M7-01, after M6.

## Passed

### 1-fourteen-days-on-schedule.mjs: pass

Before, at the lock (1):
```
FAIL: no gate record at docs/launch/gate.md
```
Now (0):
```
PASS: the simulated run has 337 runs in a row on its 60-minute schedule, all finished (14.00 days), and docs/launch/gate.md records 14 consecutive days as met with that count
```

### 2-confirmed-verdicts-on-track-record.mjs: pass

Before, at the lock (1):
```
FAIL: no gate record at docs/launch/gate.md
```
Now (0):
```
PASS: after the simulated run the local track record page shows 2 verdicts confirmed by a person, as the database holds, and docs/launch/gate.md records the condition as met with that count
```
![gate-track-record.desktop.png](launch-gate/2-confirmed-verdicts-on-track-record.mjs/gate-track-record.desktop.png)
![gate-track-record.phone.png](launch-gate/2-confirmed-verdicts-on-track-record.mjs/gate-track-record.phone.png)

### 3-local-mode-three-platforms.mjs: pass

Before, at the lock (1):
```
FAIL: no gate record at docs/launch/gate.md
```
Now (0):
```
PASS: the quickstart workflow runs on Linux, macOS and Windows, m5-platforms.md records a pass on each, and docs/launch/gate.md records local mode on three platforms as met with a pointer to that result
```

### 4-front-and-about-approved.mjs: pass

Before, at the lock (1):
```
FAIL: no gate record at docs/launch/gate.md
```
Now (0):
```
PASS: the local site serves the front page and the About page, and docs/launch/gate.md records them as approved (met) with the approval's reference
```
![gate-about.desktop.png](launch-gate/4-front-and-about-approved.mjs/gate-about.desktop.png)
![gate-about.phone.png](launch-gate/4-front-and-about-approved.mjs/gate-about.phone.png)
![gate-front-page.desktop.png](launch-gate/4-front-and-about-approved.mjs/gate-front-page.desktop.png)
![gate-front-page.phone.png](launch-gate/4-front-and-about-approved.mjs/gate-front-page.phone.png)
