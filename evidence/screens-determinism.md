# Evidence: screens-determinism

**blocked: see BLOCKED.md** · 2 of 3 checks pass · head 0ac7bfb3 · plan b659223 · lock 3af5ef066a44
2026-12-05T04:43:51.726Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: On pull requests that change no UI at all, it fails. (check 1 runs the job's command on a docs-only change on this machine, not on the hosted GitHub Actions runner)
- not verified: On PR #351 (`onus/sources-step`), which changes only `apps/pipeline` and docs, it reported "102 states differ" in 14 components, each marked "(its files are not in this change)". (check 1 uses a docs-only change on this machine; PR #351 and its run on the hosted runner are not replayed)
- not covered: Run: https://github.com/daiyanze/breaker-delta/actions/runs/47467653818
- not covered: The PR for `onus/m3-13-public-api` failed the same way.
- not covered: `develop`'s own runs pass.
- not verified: The same UI source always gives the same pictures, so a change that touches no input of a picture never fails the job. (check 1 proves it for one docs-only change on this machine, in two runs; the hosted job on Linux is not run)
- not covered: Non-deterministic rendering since #349 (#147, CJK typography) added Noto CJK fonts with `font-display: optional` and `unicode-range` slices: a face may or may not be used depending on load timing. To be confirmed. (a suspected cause, not a requirement; the checks judge the pictures, not the cause)

Findings: 1 kept as checks, 0 dropped (the check passed)

Reported symptom, seen in a check before the work: `states differ`

## Request

> GitHub issue #354
> 
> Title: [ci] screenshots job fails on PRs that change no UI
> 
> ## Defect
> 
> The `screenshots` job (`.github/workflows/screens.yml`) runs `bun run ui:screens --base=HEAD^1 --hashes=screens-hashes.json` (`apps/web/scripts/screens.ts`). On pull requests that change no UI at all, it fails.
> 
> On PR #351 (`onus/sources-step`), which changes only `apps/pipeline` and docs, it reported "102 states differ" in 14 components, each marked "(its files are not in this change)":
> 
> BackIssues 6, Band 3, Button 6, ClassifiedAd 12, Clippings 6, CopyLink 15, Filters 12, Index 6, IndexRow 12, LanguageMenu 6, Masthead 12, NextEdition 2, SourceTile 2, WriterScores 2.
> 
> Run: https://github.com/daiyanze/breaker-delta/actions/runs/47467653818
> 
> The PR for `onus/m3-13-public-api` failed the same way. `develop`'s own runs pass.
> 
> ## Expected
> 
> The same UI source always gives the same pictures, so a change that touches no input of a picture never fails the job. A real change, even one pixel, still fails it.
> 
> ## Suspect
> 
> Non-deterministic rendering since #349 (#147, CJK typography) added Noto CJK fonts with `font-display: optional` and `unicode-range` slices: a face may or may not be used depending on load timing. To be confirmed.

## Not passed

### 1-no-ui-change-passes.mjs: FAIL (1)

Before, at the lock (1):
```
ui:screens --base=HEAD^1 --hashes=/var/folders/h8/8vx5x81j5nsbvqvhqbkp104w0000gn/T/screens-determinism-aipwTC/screens-hashes.json on a docs-only change: exit 0
ui screenshots: 6 sheets compared, no state differs


ui:screens --base=HEAD^1 on a docs-only change: exit 1
ui screenshots: 39 states differ (pictures in .ui-screens)
  FadingNotices: 12 changed  (its files are not in this change)
  Filters: 6 changed  (its files are not in this change)
  Headline: 6 changed  (its files are not in this change)
  LanguageMenu: 12 changed  (its files are not in this change)
  SourceTile: 1 changed  (its files are not in this change)
  WriterScores: 2 changed  (its files are not in this change)
```
Now (1):
```
ui:screens --base=HEAD^1 on a docs-only change: exit 0
ui screenshots: 568 sheets compared, no state differs
```

## Project tests: pass

`bun test`

## Passed

### 2-one-pixel-change-fails.mjs: pass

Before, at the lock (1):
```
ui:screens --base=HEAD^1 after a one-pixel move of WriterScores: expected exit 1 naming WriterScores alone; got exit 1, components: Band, Button, DateStrip, Filters, WriterScores
ui screenshots: 94 states differ (pictures in .ui-screens)
  Band: 4 changed  (its files are not in this change)
  Button: 6 changed  (its files are not in this change)
  DateStrip: 6 changed  (its files are not in this change)
  Filters: 6 changed  (its files are not in this change)
  WriterScores: 72 changed  (its files are not in this change)
```
Now (0):
```
proved: a one-pixel move of WriterScores fails the screenshots job and names WriterScores alone, with the base's hashes and without (ui screenshots: 72 states differ / ui screenshots: 72 states differ)
```

### 3-docs-only-change-passes.mjs: pass

Before, at the lock (1):
```
ui:screens --base=HEAD^1 on a docs-only change: exit 1
ui screenshots: 6 states differ (pictures in .ui-screens)
  Filters: 6 changed  (its files are not in this change)
```
Now (0):
```
proved: a docs-only change passes the screenshots job with no state that differs, with the base's hashes and without (ui screenshots: 1440 pictures, all as in the base / ui screenshots: 568 sheets compared, no state differs)
```
