# [M6-01a] Simulated 14-day run

## Summary
Prove the 14-day behaviour quickly instead of waiting 14 real days. Drive the pipeline's `tick()` with a fake clock (time is already a parameter in the core) through 14 days of slots at the default interval, against a fresh local database, with recorded fixture sources and the fake model from M1. Nothing is fetched and no hosted model is called.

## Acceptance criteria
- [ ] Every slot of the 14 simulated days has a finished run; a run stopped midway resumes from `run_steps`.
- [ ] At least one topic becomes a wave and registers a prediction with its hash, in the same transaction.
- [ ] The prediction's 14-day review comes due inside the simulation, a verdict is confirmed through the desk action, and it shows on the track record page.
- [ ] Waves decay and at least one goes flat; the changes list shows the seven change types that the fixtures can produce.
- [ ] The simulation runs in `bun test` (or one script) in under five minutes and leaves no file behind.

## Depends on
None (#54 is not needed: this runs locally).

Size: M (rough estimate). Owner: Can be implemented by Claude; the owner reviews and merges.

Owner's decision (2026-12-06): the launch gate's "14 consecutive days on schedule" is verified by this simulation; the real 14-day observation on the official instance is deferred until after M6.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

