# Evidence: m6-02-security

**pass** · 1 of 1 checks pass · head 1f120f10 · plan dcc58e4 · lock 454e780cc3b0
2026-12-06T07:43:45.901Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: A review note exists and every finding is closed. (check 1 reads the note and requires every finding to cite the PR or issue that closes it, as the owner's note on #97 allows; with no network it cannot see whether a cited PR is merged or a cited issue exists, nor whether the findings are right or complete)
- not verified: Secrets, permissions, rate limits, admin protection, workflows in the public repository. (check 1 requires the note to cover the five areas and to name every workflow file and every secret name the workflows read or the Cloudflare guide sets; how deep the review went in each area, and the hosted settings it covers (GitHub secrets, environments and rulesets, Cloudflare token scopes), are left to review)
- not covered: `bun run check` passes.
- not covered: Rule changes are tested.
- not covered: No invariant in `CLAUDE.md` is broken.

## Request

> [M6-02] Security review
> 
> ## Summary
> Secrets, permissions, rate limits, admin protection, workflows in the public repository.
> 
> ## Acceptance criteria
> - [ ] A review note exists and every finding is closed.
> 
> ## Depends on
> M4
> 
> ## Definition of done
> - [ ] Acceptance criteria met
> - [ ] `bun run check` passes
> - [ ] Rule changes are tested
> - [ ] No invariant in `CLAUDE.md` is broken

## Project tests: pass

`bun test`

## Passed

### 1-review-note-findings-closed.mjs: pass

Before, at the lock (1):
```
FAIL: no review note: no Markdown file at the root or under docs/ has a first heading that says "security review"
```
Now (0):
```
PASS: docs/security-review.md reviews secrets, permissions, rate limits, admin protection and workflows, names all 12 workflows and 12 secrets, and each of its 12 findings cites the PR or issue that closes it
```
