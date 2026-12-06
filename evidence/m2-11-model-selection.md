# Evidence: m2-11-model-selection

**pass** · 3 of 3 checks pass · head 21641335 · plan 4fef655 · lock 93e47511eeb4
2026-12-06T00:42:41.337Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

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

## Request

> # [M2-11] Model selection
> 
> ## Summary
> Run the candidates through the evals, set the default chains for assign and summarize, write an ADR.
> 
> ## Acceptance criteria
> - [ ] Every candidate has metrics.
> - [ ] Chinese and Japanese summaries are spot-checked by the owner.
> 
> ## Depends on
> M2-09, M2-10, M0-14
> 
> ## Definition of done
> - [ ] Acceptance criteria met
> - [ ] `bun run check` passes
> - [ ] Rule changes are tested
> - [ ] No invariant in `CLAUDE.md` is broken
> 
> Size: M (rough estimate). Owner: Owner decides or operates; Claude can do the implementation part.
> 
> ## Updated 2026-12-06
> Owner decisions (2026-12-06): #51 is dropped, so the selection rests on the committed synthetic cases only and records no agreement count. The Chinese and Japanese spot-check is done by a tool-less model session (invariant 6: the coding session never reads the summaries) and its verdict is recorded in the ADR. The chosen chains become the defaults of `assignProviders` and `summarizeProviders` in `@bd/contracts` (now `[]`), so production needs no hand-written settings row (#54). Keys reach the evals only through the `evals` workflow's secrets. Depends on: M2-09, M0-14. Owner: agent; the owner merges the protected-path PR.

## Project tests: pass

`bun test`

## Passed

### 1-candidates-have-metrics.mjs: pass

Before, at the lock (1):
```
FAIL: no model-selection ADR in docs/adr (a record after 0022 about the assign and summarize chains)
```
Now (0):
```
PASS: 4 candidates (openai/gpt-oss-120b, gemini-flash-lite-latest, llama-3.3-70b-versatile, gemini-flash-latest) each have metric counts in 0023-model-selection.md, keys only from the evals workflow's secrets
```

### 2-zh-ja-spot-check.mjs: pass

Before, at the lock (1):
```
FAIL: no model-selection ADR in docs/adr (a record after 0022 about the assign and summarize chains)
```
Now (0):
```
PASS: 0023-model-selection.md records a tool-less Chinese and Japanese spot-check of a summarize candidate
```

### 3-default-chains.sh: pass

Before, at the lock (1):
```
FAIL: the seeded settings row has an empty assignProviders: production would need a hand-written settings row
```
Now (0):
```
PASS: a fresh database seeds non-empty default chains, keys by name only, and a run calls them in order (assign: groq openai/gpt-oss-120b -> gemini gemini-flash-lite-latest; summarize: gemini gemini-flash-lite-latest -> groq openai/gpt-oss-120b)
```
