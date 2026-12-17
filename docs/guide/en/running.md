---
title: Running.
summary: Run your own Breaker Delta on your machine, from one downloaded file.
updated: 2026-12-11
nav: Running
group: self-hosting
order: 20
---

## Two ways to run

Breaker Delta runs the same code in two places:

- **On your machine** (local mode): one program runs the pipeline, which
  scans the sources and keeps a SQLite database, and the site, which shows
  what it found. No cloud account. This page covers it.
- **On Cloudflare**: two Workers, a D1 database and an R2 bucket on your
  own account. See [Deploying to Cloudflare](cloudflare.md).

To run it on a server that others can reach, and for the whole path from
first start to upgrades, see [Self-hosting](self-hosting.md).

Once it runs, [the desk](desk.md) is where you set it up,
[Settings](settings.md) lists what you can change, and
[Models](models.md) explains who writes the summaries.

## Download and start

Each release on the
[Releases page](https://github.com/daiyanze/breakerdelta/releases)
carries one file per system; take the newest. (v1.0.0 and v1.1.0 were
recorded after they shipped and carry none.)

- `breakerdelta-macos-arm64.tar.gz` for a Mac with Apple silicon;
- `breakerdelta-linux-x64.tar.gz` for Linux;
- `breakerdelta-windows-x64.tar.gz` for Windows.

Each holds a single program that needs nothing else installed. Unpack it
and start it from a terminal:

```sh
tar -xzf breakerdelta-macos-arm64.tar.gz
./breakerdelta
```

On Windows the program inside is `breakerdelta.exe`; Windows 10 and later
have `tar` in PowerShell.

The macOS file is not signed. If macOS refuses to open it after a browser
download, clear the quarantine flag once:
`xattr -d com.apple.quarantine ./breakerdelta`.

## What starts

The program prints where everything is:

- **The site** at http://127.0.0.1:8788.
- **The desk** at http://127.0.0.1:8788/admin. Opened from the same
  computer, it needs no password.
- **The pipeline** at http://127.0.0.1:8787. Its `/health` gives the status
  of the last run.

Both listen on 127.0.0.1 only, so other machines on your network cannot
reach them. Ctrl+C stops the program; it waits for a run in progress to
finish, and a second Ctrl+C stops it at once.

The first run waits until you finish the setup on the desk: who can open
the desk, what your site is called, who writes the summaries, which sources to read, then the first
scan. After that a run starts every 60 minutes by default (setting
`runIntervalMinutes`). The front page fills in as runs find waves; it is
empty until the first run ends.

## Where the data lives

The downloaded program keeps its data in your user data folder, so it
survives restarts whichever folder you start it from:

- macOS: `~/Library/Application Support/breakerdelta`
- Linux: `$XDG_DATA_HOME/breakerdelta`, else `~/.local/share/breakerdelta`
- Windows: `%LOCALAPPDATA%\breakerdelta`

Versions before the rename used a folder called `breaker-delta`; if that
folder is there and `breakerdelta` is not, the program keeps using it.

Set `BD_DATA_DIR` to put it elsewhere. The folder holds `content.db` (what
the site shows), `private.sqlite` (the mailing list), `keys.env` (keys,
readable by you only) and the drawn share cards. Deleting `keys.env` makes
every subscription link already sent stop working. To start over, stop the
program and delete the folder.

## Upgrading

1. Stop the program with Ctrl+C and wait for it to exit.
2. Copy the data folder somewhere safe. An upgrade only adds to the
   database, but an older version is not tested on a newer database, so the
   copy is how you go back.
3. Unpack the new release over the old program.
4. Start it as before, with the same data folder. It applies what the
   database is missing and logs `applied migrations: ...`. A migration that
   fails is rolled back and the program stops, leaving the database as it
   was.

## From source

With [Bun](https://bun.sh) and git, the same thing runs from a clone:

```sh
git clone https://github.com/daiyanze/breakerdelta.git
cd breakerdelta
bun install
bun run local
```

Run from source, the data stays in `.bd-data/` in the folder you started
it from. `bun run build:local` builds the downloadable program into
`dist/breakerdelta`.

## Environment variables

All are optional and read once, at start.

- `BD_DATA_DIR`: the data folder.
- `BD_PORT` (8787) and `BD_WEB_PORT` (8788): the pipeline's and the site's
  ports.
- `BD_SOURCES`: `fixtures` reads each source's recorded sample instead of
  the network.
- `MODEL_DRIVER`: `fake` uses a fake model whose texts are marked `[fake]`.
- `READ_SOURCE`: `fixtures` makes the site show built-in sample data, to
  see every page before your own runs have found anything.
- `BD_BRIDGE_COMMAND`: the agent the model bridge runs. See
  [Models](models.md).
- Each provider's key, by the name its `apiKeyRef` gives, for example
  `GROQ_API_KEY`.
- `PROBE_TOKEN`: turns on `/__tick` on the pipeline, which starts a run
  now, for requests with `Authorization: Bearer <token>`.
- `REPORT_TOKEN`: turns on `/__report`, run counts, model usage and open
  alerts, the same way.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`: the mail server,
  also read from `keys.env`. Mail is sent only once Settings also sets
  `mailDelivery` to `smtp` and `mailFromAddress`.
- `ALERT_EMAIL`: where alerts are mailed, once mail is on.

A value the program cannot use stops it with exit code 2 and a line that
says why.

## When something is wrong

- **The front page is empty.** No run has finished yet, or setup is not
  done, or the last run found no wave. `/health` on the pipeline gives the
  last run.
- **`Failed to start server. Is port 8788 in use?`** Another copy is still
  running. Stop it, or start with other ports:
  `BD_PORT=9787 BD_WEB_PORT=9788 ./breakerdelta`.
- **A run ends `failed`.** A step failed 3 times in a row (setting
  `stepMaxAttempts`). That slot is not run again; the next one is. The
  desk's Scans tab says which step.
- **No topics or waves.** No model can group echoes into topics: the
  desk's Settings tab says so. See [Models](models.md).
- **`stored settings are invalid`.** A setting is out of its range. Put the
  old value back in the desk's Settings tab.
