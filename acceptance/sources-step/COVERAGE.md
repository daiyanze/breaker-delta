# Coverage: sources-step

- not covered: Every datum the site's query layer needs has an owner and the site reads the content database
- not covered: The decision and its contracts are in ADR 0021; the plan is `docs/plans/site-facts.yaml` (`sources-step`).
- not covered: `StepDeps.groups` becomes `readonly ListedGroup[]`. (checks pass a `ListedGroup[]` to `buildSteps`, but nothing typechecks the field's declared type)
- not covered: No other caller: #153 may call `syncSources` later.
- not covered: The owner's answer to question 2 of the record (may a failed sources step fail the run) comes first.
- not covered: `docs/verify-local/features/first-run.md` says 13 steps and what the tables hold; `docs/schema.md` names the step.
- not covered: The preview seed exports the new tables by itself (`seedSql`), and its tests need no change: "holds no fetched text" reads echoes, topics, summaries and predictions.
- not covered: The shared preview database, already seeded, does not get them: #248.
- not covered: Depends on #323, #324.
- not verified: `bun test apps/pipeline/test/sources.test.ts` passes, with tests for: (the list of behaviours). Checks 1 and 2 run the writer's file and need it to pass with at least 10 tests, and over `d1Limited`, but cannot see that each listed behaviour has its own test there; each behaviour is proved instead by the acceptance test `sync-sources.behaviour.ts`, written from ADR 0021.
- not verified: two `syncSources` started at once on an empty database both succeed. Proved on one bun:sqlite connection with both calls interleaved at their awaits, not on two D1 connections.
