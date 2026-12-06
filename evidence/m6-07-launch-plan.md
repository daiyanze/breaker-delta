# Evidence: m6-07-launch-plan

**pass** · 1 of 1 checks pass · head beb065bb · plan fdf4e1f · lock 1bbeba4e6cc3
2026-12-06T09:18:53.206Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: Alert channel. (The check finds a section that names a concrete channel. Alerts (#84) are not built, so no check can see that an alert actually reaches that channel.)
- not verified: withdrawal procedure from the desk. (The check proves the steps name the real desk path, tab and action, and that each path and tab exists. It does not withdraw a summary by following the steps.)
- not verified: who answers comments and when, with the owner as the default responder. (A text check: the section names the owner, "default" and a time. Where comments are posted is outside the repository.)
- not verified: A one-page plan exists. ("One page" is estimated at 650 words or fewer and about 66 printed lines or fewer. No page is printed.)
- not covered: The owner's review of the PR settles the names and times.

## Request

> [M6-07] Launch-day plan
> 
> ## Summary
> Alert channel, withdrawal procedure, who answers comments and when.
> 
> ## Acceptance criteria
> - [ ] A one-page plan exists.
> 
> ## Updated 2026-12-06
> Relabelled `owner:agent-ok`: the agent writes the one-page plan (alert channel, withdrawal procedure from the desk, who answers comments and when, with the owner as the default responder). The owner's review of the PR settles the names and times.

## Project tests: pass

`bun test`

## Passed

### 1-one-page-plan.mjs: pass

Before, at the lock (1):
```
FAIL: no launch-day plan: no Markdown file under docs/ with 'launch' in its name
```
Now (0):
```
docs/launch-day.md: one page (449 words, ~56 lines); alert, withdrawal and comments sections; withdrawal in 6 steps via /admin "Corrections" / "Retract"; owner is default responder with a time; every desk path, script and file it names exists
```
