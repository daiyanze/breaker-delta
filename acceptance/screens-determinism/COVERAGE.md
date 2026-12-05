# Coverage: screens-determinism (#354)

Checks 1 and 2 run `apps/web/scripts/screens.ts` as the `screenshots` job does, on this machine (macOS locally, not the job's pinned ubuntu-24.04 runner), in a throwaway copy of the checkout.

- not verified: On pull requests that change no UI at all, it fails. (check 1 runs the job's command on a docs-only change on this machine, not on the hosted GitHub Actions runner)
- not verified: On PR #351 (`onus/sources-step`), which changes only `apps/pipeline` and docs, it reported "102 states differ" in 14 components, each marked "(its files are not in this change)". (check 1 uses a docs-only change on this machine; PR #351 and its run on the hosted runner are not replayed)
- not covered: Run: https://github.com/daiyanze/breaker-delta/actions/runs/47467653818
- not covered: The PR for `onus/m3-13-public-api` failed the same way.
- not covered: `develop`'s own runs pass.
- not verified: The same UI source always gives the same pictures, so a change that touches no input of a picture never fails the job. (check 1 proves it for one docs-only change on this machine, in two runs; the hosted job on Linux is not run)
- not covered: Non-deterministic rendering since #349 (#147, CJK typography) added Noto CJK fonts with `font-display: optional` and `unicode-range` slices: a face may or may not be used depending on load timing. To be confirmed. (a suspected cause, not a requirement; the checks judge the pictures, not the cause)
