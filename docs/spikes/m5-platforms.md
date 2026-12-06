# M5-04: local mode on three platforms, by the docs (#92)

Date: 2026-12-06.

The `quickstart` workflow (`.github/workflows/quickstart.yml`) runs
`scripts/quickstart.ts` on GitHub-hosted runners. On each one the script
follows the Quickstart in `README.md` literally, in a fresh folder: it runs
the Quickstart's commands as the README lists them (`git clone`, `cd`,
`bun install`, `bun run local`), waits until the pipeline's first run has
finished, and checks that the site answers at the address the Quickstart
says to open (`http://127.0.0.1:8788`).

As a user would: the Bun installer line is skipped because the runner
installs Bun first (the line says "skip if Bun is installed"); the
`git clone` line runs as written, with git told in its environment that the
repository's URL means the runner's checkout, so a pull request tests its own
commit; the first run uses the recorded fixture sources and the fake model,
so it fetches no source and needs no key.

## Result

Run: https://github.com/daiyanze/breaker-delta/actions/runs/47600804935
(commit `7cf6bf45`, PR #399).

| Platform | Runner | Result |
| --- | --- | --- |
| Linux | `ubuntu-latest` | pass |
| macOS | `macos-latest` | pass |
| Windows | `windows-latest` | pass |

## What the earlier runs found

- Windows checks out files with CRLF line ends: the script read no
  Quickstart from `README.md` until it ignored them.
- Windows' Git Bash reports its folder as `/d/a/...`, a path the launcher
  cannot start a process in: the script now lets bash change folder itself.

Neither was a fault in the Quickstart or in local mode. The docs no longer
say the site shows a placeholder: it reads what the pipeline stores
(`README.md`, `docs/local-mode.md`).
