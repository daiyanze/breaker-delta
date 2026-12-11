# Local mode

> Running an instance is explained in the guide,
> [running.md](guide/en/running.md). This page keeps what contributors need:
> the reasons behind each choice, and the details the guide leaves out.

Breaker Delta on your own machine: no cloud account, no Cloudflare tooling
(ADR 0018). One process runs the pipeline, which scans the sources and keeps
a SQLite database, and the site, which shows what it found. The Quickstart
in `README.md` gets it running; this page explains what you then have and
how to change it.

## What you need

- From source: [Bun](https://bun.sh) and git. Checked with Bun 1.4.2 on
  macOS. Nothing else is installed globally.
- The downloaded file: nothing. See "Without cloning" below.

## What starts

`bun run local` prints where everything is:

```text
[pipeline] applied migrations: 0000_init.sql, ...
[local] pipeline http://127.0.0.1:8787, site http://127.0.0.1:8788, data in /path/to/.bd-data
[local] Ctrl+C to stop.
[pipeline] tick {"slot":"20261205T0500","started":true,"status":"done","resumed":false}
```

- **The site**, http://127.0.0.1:8788. Both servers listen on 127.0.0.1
  only, so other machines on your network cannot reach them.
- **The pipeline**, http://127.0.0.1:8787. `/health` answers
  `{"ok":true,"lastRun":{...}}`, with the status of the last run.
- **The first run** starts at once. After that, the pipeline checks every
  60 seconds whether a new run is due. A run covers one slot of
  `runIntervalMinutes` (a setting, default 60), so by default there is one
  run an hour. A run cut short (the process killed mid-run) carries on from
  its last finished step once its lease has run out (`runLeaseMinutes`,
  default 30).
- **Stop** with Ctrl+C. It waits for a run in progress to finish; press
  Ctrl+C again to stop at once.

### What the site shows today

The site reads the same database the pipeline writes (`content.db` in the
data folder). Before the first run ends the front page says no run has
finished yet; after it, it shows what the run found: waves, topics, changes
and echoes.

To see the whole site (front page, topics, changes, echoes, track record,
sources, in English, Chinese and Japanese), start it on the built-in sample
data instead:

```sh
READ_SOURCE=fixtures bun run local
```

`?set=busy`, `?set=fresh` or `?set=quiet` on any page picks another sample
set; `FIXTURE_SET` sets the default. The sample data is the same in every
copy; it is not what your pipeline found.

### What a run does by default

- **Sources:** it fetches the real sources over the network
  (`BD_SOURCES=live`).
- **Model:** it calls none. The provider chains in the settings are empty
  until you set one (below), so the steps that need a model (grouping echoes
  into topics, writing summaries) are skipped and the run still ends `done`.
  You get echoes, but no topics, waves or summaries.

To run with no network at all, on each source's recorded sample and with a
fake model whose texts are marked `[fake]`:

```sh
BD_SOURCES=fixtures MODEL_DRIVER=fake bun run local
```

## Where the data lives

| Started as | Data folder |
| --- | --- |
| `bun run local` | `.bd-data/` in the folder you started it from (git ignores it) |
| The downloaded file, macOS | `~/Library/Application Support/breaker-delta` |
| The downloaded file, Linux | `$XDG_DATA_HOME/breaker-delta`, else `~/.local/share/breaker-delta` |
| The downloaded file, Windows | `%LOCALAPPDATA%\breaker-delta` |

`BD_DATA_DIR=/some/folder` puts it anywhere, for either. The folder holds
`content.db` (the database), `private.sqlite` (the private database: the
mailing list, which only the pipeline opens; #81), `keys.env` (the keys,
readable by you only: a provider key typed in first-run setup, and
`SUBSCRIBE_SECRET`, which signs the confirm, preferences and unsubscribe
links and is made on first start) and the drawn share cards. Deleting
`SUBSCRIBE_SECRET` makes every link already sent stop working. It survives restarts:
started again in the same hour, the log says
`"started":false,"reason":"slot already ran"`. To start over, stop the app
and delete the folder.

## Without cloning

The release workflow (`.github/workflows/release.yml`) attaches one file per
OS to each `v*` release, as `breaker-delta-<os>-<arch>.tar.gz` (for example
`breaker-delta-macos-arm64.tar.gz`). It holds a single executable that
starts the pipeline and the site together, with no Bun needed:

```sh
tar -xzf breaker-delta-macos-arm64.tar.gz
./breaker-delta
```

On Windows the file inside is `breaker-delta.exe`. A macOS download from a
browser may be blocked as unsigned; `xattr -d com.apple.quarantine
breaker-delta` lifts that. Every release made by `release-record.yml`
carries them; v1.0.0 and v1.1.0, recorded after they shipped, and the
v0.x releases of the earlier project do not. To build the same file from a
clone:

```sh
bun run build:local      # writes dist/breaker-delta
./dist/breaker-delta
```

It reads the same variables as `bun run local` and keeps its data in your
user data folder (table above).

## Upgrading

Your data is kept when you move to a newer version:

1. **Stop the app** with Ctrl+C and wait for it to exit.
2. **Back up the data folder** (see "Where the data lives"). An upgrade only
   adds to the database, but nothing removes a migration again, and an
   older version is not tested on a newer database. The copy is how you go
   back.
3. **Replace the program.** For the downloaded file, unpack the new archive
   over the old executable. From a clone, `git pull` and `bun install`, then
   `bun run local` (or `bun run build:local` again).
4. **Start it as before**, with the same data folder (`BD_DATA_DIR` if you
   set one). At start-up the pipeline applies every database migration the
   database has not had yet, in order, each one in its own transaction, and
   logs them:

   ```text
   [pipeline] applied migrations: 0006_evidence.sql, 0007_desk_audit.sql
   ```

   No such line means the database was already up to date. A migration that
   fails is rolled back and the app stops, so the database is left as it
   was before that migration.

To see which migrations a database has, with the app stopped:

```sh
sqlite3 .bd-data/content.db "SELECT name FROM _migrations ORDER BY name"
```

The last name is the database's schema version. It matches the newest file
in `packages/db/migrations` once the current version has started on it.

A database made from a development branch of #74 may also list
`0006_desk_audit.sql`, the earlier name of `0007_desk_audit.sql`. That is
harmless: both create the same table and index with `IF NOT EXISTS`, so the
new name applies as a no-op and nothing needs resetting.

## Using a model

Each run reads the provider chains from the settings, `assignProviders`
(grouping echoes into topics) and `summarizeProviders` (writing summaries).
Each provider is an OpenAI-compatible endpoint; `docs/providers.md` explains
the chains and the keys. A key is never stored in the settings: a provider
names the environment variable that holds it (`apiKeyRef`), and you set that
variable when you start the app.

**Your own agent, through the local bridge.** The launcher can start a small
bridge that answers each model call by running an agent CLI once, with its
tools turned off. For Claude Code:

```sh
BD_BRIDGE_COMMAND='["claude","--print","--tools","","--strict-mcp-config","--setting-sources","","--disable-slash-commands","--no-session-persistence"]' bun run local
```

The log then says `[local] model bridge http://127.0.0.1:8789/v1`. The
launcher refuses a `claude` command without those flags, and warns for any
other CLI, which it cannot check. Why each flag is there:
`docs/providers.md`, "Local bridge".

**Changing the settings.** The desk's Settings tab
(http://127.0.0.1:8788/admin?tab=settings) is the way. Without the desk,
for a script or a test, change the settings row in the database with
`sqlite3`, after the first run has created it, and add the same value to
the history as the app does. To put the bridge first in both chains, from
the folder you start the app in:

```sh
sqlite3 .bd-data/content.db "
BEGIN;
UPDATE settings SET
  json = json_set(json,
    '$.assignProviders', json('[{\"name\":\"bridge\",\"baseUrl\":\"http://127.0.0.1:8789/v1\",\"model\":\"local-agent\"}]'),
    '$.summarizeProviders', json('[{\"name\":\"bridge\",\"baseUrl\":\"http://127.0.0.1:8789/v1\",\"model\":\"local-agent\"}]')),
  updated_at = CAST(unixepoch('subsec') * 1000 AS INTEGER)
WHERE id = 1;
INSERT INTO settings_history (json, changed_at) SELECT json, updated_at FROM settings WHERE id = 1;
COMMIT;"
```

The next run reads the new value; a run already under way keeps the old one.
Every setting, its default and its range is in `docs/settings.md`. A value
outside a setting's range makes the settings unreadable and every run fail
with `stored settings are invalid`; put the old value back to recover.

## Fourteen simulated days

`bun scripts/simulate.ts` (#391) runs the pipeline through
more than 14 days of hourly slots in a few seconds: a fake clock, the
recorded fixture sources and the fake model, so nothing is fetched and no
model is called. It stands in for the 14-day gate on M1 (#96); the official
instance's own 14 days are #392.

```sh
bun scripts/simulate.ts                       # a temporary folder, removed after
bun scripts/simulate.ts --data-dir /tmp/sim   # keep the folder
BD_DATA_DIR=/tmp/sim BD_SOURCES=fixtures MODEL_DRIVER=fake bun run local   # read it on the local site
```

What it does so that every change type happens with fixtures that never
change:

- From hour 72, four RSS groups also list follow-up items about the first
  wave, written by the script under `example.org`, so the wave rises and
  its summary gets a second version. After that no echo is new, so waves
  decay and go flat.
- At hour 48 the desk's own actions correct one summary and withdraw
  another; after each slot they confirm every verdict the review step
  proposed. The review step's news search gets three synthetic results.
- It goes on past day 14 (at most 18) until a prediction came due and its
  verdict was confirmed: a 14-day review is due 14 days after its wave
  formed.

The simulated days end before the real time it starts, so the site, which
reads on the real clock, shows them. `--stop-after <step> --stop-slot <n>`
stops the process right after that step of the n-th slot, as a killed
process would; the same command again on the same folder resumes the run
from `run_steps`.

## Traffic drill

`bun run drill` sends launch-day traffic at local mode (#98). It runs local
mode once on the fixture sources with the fake model, then serves the site
over that database and sends 400 page requests, 25 at a time: mostly the
front page, then topic pages, Changes, the track record, About and the other
languages. It prints the status codes, latency, how many pages came from the
page cache and how many database reads each page cost, and exits 1 when
fewer than 90% came from the cache or a page cost more than 8 reads on
average (`apps/web/scripts/drill.ts`). `DRILL_REQUESTS` and
`DRILL_CONCURRENCY` change the volume. It needs no network and leaves
nothing behind.

## Environment variables

Read once, at start. All are optional.

| Variable | Default | What it does |
| --- | --- | --- |
| `BD_DATA_DIR` | see "Where the data lives" | The data folder |
| `BD_PORT` | 8787 | The pipeline's port |
| `BD_WEB_PORT` | 8788 | The site's port |
| `BD_TICK_SECONDS` | 60 | Seconds between checks for a due run |
| `BD_SOURCES` | `live` | `fixtures`: each source's recorded sample, no network |
| `MODEL_DRIVER` | unset | Unset: the chains in the settings. `fake`: the fake model |
| `READ_SOURCE` | unset | `fixtures`: the site shows the sample data |
| `FIXTURE_SET` | `busy` | The sample set when the page names none |
| `PROBE_TOKEN` | unset | Turns on `/__tick` (start a run now) and `/__probe` (can each source be reached) on the pipeline, for requests with `Authorization: Bearer <token>` |
| `BD_JOBS_TOKEN` | unset | Turns on `/__jobs`, the summarize job queue's API (ADR 0025), the same way; `bun run jobs` reads its own variables (`docs/providers.md`, "Job queue") |
| `REPORT_TOKEN` | unset | Turns on `/__report`, run counts, model usage of the last days and open alerts (#84), the same way |
| `BD_BRIDGE_COMMAND` | unset | The agent CLI the bridge runs, as a JSON array; unset, no bridge |
| `BD_BRIDGE_PORT` | 8789 | The bridge's port, on 127.0.0.1 |
| `BD_BRIDGE_TIMEOUT_SECONDS` | 120 | A bridge call running longer is stopped |
| `BD_BRIDGE_ENV` | unset | More variable names the agent may see, comma-separated |
| Each provider's `apiKeyRef` | unset | Its key, for example `GROQ_API_KEY` |
| `SUBSCRIBE_SECRET` | from `keys.env` | Signs the subscription links (#81); set, it is used in place of the one in `keys.env` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | unset (port 587) | The SMTP server mail goes through (#157), also read from `keys.env`. Port 465 is TLS at once; on others STARTTLS is used when the server offers it. A user and password are sent only over TLS, or to this machine (127.0.0.1, ::1, localhost); a relay elsewhere without TLS gets no password and every send is retried with `smtp 530 5.7.0`. Mail is sent only once the desk's settings also set `mailDelivery` to `smtp` and a sender address (`mailFromAddress`); until then local mode sends nothing and hides the subscribe form |
| `ALERT_EMAIL` | unset | The owner's address for alerts (#84): each alert in `/__report` (no run for too long, a failed run, a verdict waiting) is mailed there once, over the same mail settings. Unset, or with mail off, alerts stay in `/__report` only |

A value the launcher cannot use (`BD_SOURCES=web`, a bridge command that is
not a JSON array) stops it with exit code 2 and a line saying why.

For example, to ask for a run now instead of waiting up to a minute:

```sh
PROBE_TOKEN=pick-a-secret bun run local
curl -H 'Authorization: Bearer pick-a-secret' http://127.0.0.1:8787/__tick
```

A slot runs once: in a slot that already ran, the answer is
`{"slot":"...","started":false,"reason":"slot already ran"}`.

## When something is wrong

- **The front page is empty.** No run has finished yet, or the last one
  found no wave; see "What the site shows today". The pipeline's
  `/health` gives the last run.
- **`Failed to start server. Is port 8788 in use?`** Another copy is
  still running, or something else holds 8787 or 8788. Stop it, or start
  with other ports:
  `BD_PORT=9787 BD_WEB_PORT=9788 bun run local`.
- **A run ends `failed`.** A step failed `stepMaxAttempts` times in a row
  (a setting, default 3). That slot is not run again; the next slot is.
  `/health` shows the last run's status. A log line `tick failed: stored
  settings are invalid` means a setting is out of range (see "Changing the
  settings").
- **No topics or waves.** No model is set up; see "Using a model".

For contributors, `docs/verify-local/README.md` starts an isolated copy with
its own data folder and checks each feature.

## Public data export

`bun run export` (#85) writes the content database as files, by a table
allow-list, and pushes them to a git repository: the public data
repository. `bun run restore` rebuilds a content database from a checkout
of it.

```sh
bun run export --repo git@github.com:<owner>/<data-repo>.git   # or BD_EXPORT_REPO
bun run restore --from <checkout of the data repo> --data-dir /tmp/restored
BD_DATA_DIR=/tmp/restored BD_SOURCES=fixtures MODEL_DRIVER=fake bun run local
```

- What goes out is decided in `scripts/data-export.ts`: `TABLES` is the
  allow-list, `LEFT_OUT` the content tables kept back (model usage, the
  desk's audit log, first-run setup), `REDACT` the columns changed on the
  way out (desk editors' ids become `desk`; error messages and echo
  excerpts, fetched text the site never shows, become null). A
  test fails when a new table is in neither list, or an exported table
  gains a column nobody reviewed.
- A restored database has no echo excerpts, so local mode run over it
  gives the models only the titles of the echoes it had before.
- Only `content.db` is opened. The private database (`private.sqlite`:
  subscribers, sends, deliveries) is never read.
- The push uses git's own credentials (an SSH deploy key or a credential
  helper); the command reads no secret. An export equal to the last one
  pushes nothing.
- On Cloudflare the content database is D1. Export it with
  `wrangler d1 export bd-content --remote --output content.sql`, load it
  into a SQLite file (`sqlite3 <dir>/content.db < content.sql`), then run
  `bun run export --data-dir <dir>`. `.github/workflows/export.yml` does
  this once a day once it is set up (`docs/deploy-cloudflare.md`, "Public
  data export").
