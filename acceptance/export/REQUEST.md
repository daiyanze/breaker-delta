# [M4-12] ExportWorkflow

## Summary
Export the content database by table allow-list and push it to the public data repository.

## Acceptance criteria
- [ ] The export contains nothing from the private database.
- [ ] The content database can be rebuilt from an export.

## Depends on
M1-01, M0-13

## Definition of done
- [ ] Acceptance criteria met
- [ ] `bun run check` passes
- [ ] Rule changes are tested
- [ ] No invariant in `CLAUDE.md` is broken

Size: M (rough estimate). Owner: Can be implemented by Claude; the owner reviews and merges.
