# The job runner as a LaunchAgent (macOS)

`bun run jobs` (ADR 0025, 0030) answers the hosted pipeline's summarize
and assign jobs with your own Claude Code. This folder starts it at login
and keeps it running, so you need no terminal window open for it.

## Before you install

1. The pipeline side is set up as in `docs/providers.md`, "Job queue":
   `BD_JOBS_TOKEN` on `bd-pipeline`, the Access service token, and
   `queue://local` first in `summarizeProviders` and, for assign, in
   `assignProviders`.
2. `~/.config/bd/jobs.env` exists with `BD_JOBS_URL`, `BD_JOBS_TOKEN`,
   `BD_JOBS_ACCESS_ID`, `BD_JOBS_ACCESS_SECRET` and `BD_BRIDGE_COMMAND`,
   and is `chmod 600`. It stays outside the repository.
3. `bun` and `claude` are on the `PATH` of a login shell (`zsh -l`), and
   Claude Code is signed in.

## Install

From your own terminal (not inside a coding agent), in the checkout:

```sh
sh apps/local/launchd/install.sh
```

It checks `jobs.env`, runs one poll (`bun run jobs --once`, which may
answer jobs that are waiting, so it can take a few minutes), then writes
`~/Library/LaunchAgents/com.breakerdelta.jobs.plist` with this checkout's
path and starts it. Run it again after moving the checkout.

## Check and stop

```sh
launchctl print gui/$(id -u)/com.breakerdelta.jobs | head   # running?
tail -f ~/Library/Logs/bd-jobs.log                           # job ids and outcomes only
sh apps/local/launchd/install.sh uninstall                    # stop and remove
```

After `git pull`, the runner keeps the code it started with. If the
pipeline's prompt version changes, the log says so; restart it with
`launchctl kickstart -k gui/$(id -u)/com.breakerdelta.jobs`.

The Mac must be awake for jobs to be answered. While it sleeps, the
pipeline waits `queueFallbackMinutes` (30) after the last poll and then
uses the rest of the chains.
