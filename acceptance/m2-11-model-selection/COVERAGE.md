# Coverage of m2-11-model-selection

- not verified: Run the candidates through the evals. Real model calls happen only in the `evals` CI workflow; check 1 sees only that the eval accepts the provider files offline and that the ADR carries a count for every candidate, not that the counts came from a run.
- not verified: Every candidate has metrics. Check 1 reads the counts written in the ADR (a line naming each candidate's model with an "n/m" count, per task); it cannot tell a measured count from a written one. "Candidate" is taken as every provider in the JSON files under `evals/` (outside `evals/cases/`) plus every provider of the default chains.
- not verified: Chinese and Japanese summaries are spot-checked by the owner. As updated, by a tool-less model session; check 2 sees only that the ADR has a passage recording a tool-less Chinese and Japanese spot-check of a summarize candidate's model, not the spot-check, its verdict's content, or that the session had no tools.
- not verified: The Chinese and Japanese spot-check is done by a tool-less model session (invariant 6: the coding session never reads the summaries) and its verdict is recorded in the ADR. Same as above: a text check on the ADR.
- not verified: write an ADR. Checks 1 and 2 find an ADR numbered after 0022 about the assign and summarize chains; they do not check its format or that it records the decision as an ADR should.
- not covered: #51 is dropped, so the selection rests on the committed synthetic cases only and records no agreement count. No check proves the ADR omits an agreement count or that no frozen case was used.
- not verified: Keys reach the evals only through the `evals` workflow's secrets. Check 1 sees each candidate's `apiKeyRef` set in `evals.yml` from `secrets.<same name>`, and check 3 sees the default chains name keys only by `apiKeyRef`; neither sees the hosted GitHub environment.
- not verified: so production needs no hand-written settings row (#54). Check 3 proves it on a fresh local SQLite database through the pipeline core (seeding, then a run's model built from the seeded row, model calls to a stub fetch); it does not run the Cloudflare adapter or D1.
- not covered: Depends on: M2-09, M0-14.
- not covered: Owner: agent; the owner merges the protected-path PR.
- not covered: `bun run check` passes.
- not covered: Rule changes are tested.
- not covered: No invariant in `CLAUDE.md` is broken.
