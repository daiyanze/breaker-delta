GitHub issue #354

Title: [ci] screenshots job fails on PRs that change no UI

## Defect

The `screenshots` job (`.github/workflows/screens.yml`) runs `bun run ui:screens --base=HEAD^1 --hashes=screens-hashes.json` (`apps/web/scripts/screens.ts`). On pull requests that change no UI at all, it fails.

On PR #351 (`onus/sources-step`), which changes only `apps/pipeline` and docs, it reported "102 states differ" in 14 components, each marked "(its files are not in this change)":

BackIssues 6, Band 3, Button 6, ClassifiedAd 12, Clippings 6, CopyLink 15, Filters 12, Index 6, IndexRow 12, LanguageMenu 6, Masthead 12, NextEdition 2, SourceTile 2, WriterScores 2.

Run: https://github.com/daiyanze/breaker-delta/actions/runs/47467653818

The PR for `onus/m3-13-public-api` failed the same way. `develop`'s own runs pass.

## Expected

The same UI source always gives the same pictures, so a change that touches no input of a picture never fails the job. A real change, even one pixel, still fails it.

## Suspect

Non-deterministic rendering since #349 (#147, CJK typography) added Noto CJK fonts with `font-display: optional` and `unicode-range` slices: a face may or may not be used depending on load timing. To be confirmed.
