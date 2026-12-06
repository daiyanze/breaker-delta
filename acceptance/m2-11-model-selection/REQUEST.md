# [M2-11] Model selection

## Summary
Run the candidates through the evals, set the default chains for assign and summarize, write an ADR.

## Acceptance criteria
- [ ] Every candidate has metrics.
- [ ] Chinese and Japanese summaries are spot-checked by the owner.

## Depends on
M2-09, M2-10, M0-14

## Definition of done
- [ ] Acceptance criteria met
- [ ] `bun run check` passes
- [ ] Rule changes are tested
- [ ] No invariant in `CLAUDE.md` is broken

Size: M (rough estimate). Owner: Owner decides or operates; Claude can do the implementation part.

## Updated 2026-12-06
Owner decisions (2026-12-06): #51 is dropped, so the selection rests on the committed synthetic cases only and records no agreement count. The Chinese and Japanese spot-check is done by a tool-less model session (invariant 6: the coding session never reads the summaries) and its verdict is recorded in the ADR. The chosen chains become the defaults of `assignProviders` and `summarizeProviders` in `@bd/contracts` (now `[]`), so production needs no hand-written settings row (#54). Keys reach the evals only through the `evals` workflow's secrets. Depends on: M2-09, M0-14. Owner: agent; the owner merges the protected-path PR.
