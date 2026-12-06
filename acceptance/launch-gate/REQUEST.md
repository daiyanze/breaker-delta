# [M6-01] Check the launch gate

## Summary
14 consecutive days on schedule, confirmed verdicts on the track record, local mode on three platforms, drills done, front page, About page and subscription working, export healthy.

## Acceptance criteria
- [ ] All six conditions are met and recorded.

## Depends on
M2 to M5

## Definition of done
- [ ] Acceptance criteria met
- [ ] `bun run check` passes
- [ ] Rule changes are tested
- [ ] No invariant in `CLAUDE.md` is broken

Size: S (rough estimate). Owner: Owner (needs a human: accounts, secrets, decisions or confirmation).

## Updated 2026-11-21
There is no separate landing page in the UI design (#66).

## Updated 2026-12-06
Relabelled `owner:agent-ok`: the agent checks each condition with counts only (ADR 0019 readable columns) and records the result. Conditions changed by the owner's deferrals (2026-12-05 and 2026-12-06): subscription (#81), drills (#88) and export (#85) are after M6 and are no longer gate conditions. The gate is: 14 consecutive days on schedule, confirmed verdicts on the track record, local mode on three platforms (#92), front page and About page approved (#66).

## Updated 2026-12-06 (later)
Owner's decision: "14 consecutive days on schedule" and "confirmed verdicts on the track record" are verified before launch by the simulated 14-day run (M6-01a); the real observation is M7-01, after M6.
