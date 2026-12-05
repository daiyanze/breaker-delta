# Coverage: m4-06-review-run (#79)

Both checks drive the real run (`harness.ts`): the steps from `buildSteps` (`apps/pipeline/src/core/steps.ts`) on the step runner through `createPipeline(...).tick()`, over an in-memory database with every migration applied. Run 1 forms a wave and registers its prediction; run 2, 15 days later, must propose a verdict for it, and the checks read the `verdicts` row back. So the review must be reached from `buildSteps` with the model from `deps.model`. Every outbound request goes to a stub: Wikipedia pageviews in the M1-08 adapter's format, and an RSS 2.0 feed for any other host. If the work reads news evidence in another format, the stubbed duplicates of the system's own echoes are not parsed, and check 1 then proves only that echoes do not get in from the database. The model answers every review call with "hit" and cites every id it is offered, shaped as `VerdictResult` from `@bd/contracts`. Check 2 proves the undetermined rule with zero outside evidence only. It does not test where the "too little" threshold sits.

- not verified: Take due predictions, fetch external evidence, have the model propose a verdict that cites evidence ids. (Check 1 sees a proposed verdict for the due prediction that cites at least one id. It does not prove that the evidence was fetched from outside, and no real hosted source is contacted.)
- not verified: The review runs on the step runner (#171), not on Cloudflare Workflows (ADR 0018). (The checks get the verdict from a run on the step runner. They do not look for any use of Workflows.)
- not covered: The summary and acceptance criteria are unchanged.
- not covered: Depends on M1-08, M2-01
- not covered: Size: L (rough estimate). Owner: Can be implemented by Claude; the owner reviews and merges.
- not covered: Acceptance criteria met
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken
