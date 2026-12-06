# Breaker Delta

Catch waves before they break. Breaker Delta collects **echoes** (individual
items from many independent sources), stacks echoes about the same topic, and
calls it a **wave** once at least two independent sources agree. Every wave is
checked again 14 days later, and the track record is public.

> Status: 2.0 rewrite, milestone M0 (scaffold). Nothing here publishes yet.

## Quickstart

Local mode, on your own machine, with no cloud account. You need git and
[Bun](https://bun.sh):

```sh
curl -fsSL https://bun.sh/install | bash    # skip if Bun is installed
git clone https://github.com/daiyanze/breaker-delta.git
cd breaker-delta
bun install
bun run local
```

On Windows, install Bun from PowerShell instead, then run the same git and
`bun` lines:

```powershell
powershell -c "irm bun.sh/install.ps1 | iex"    # skip if Bun is installed
```

Open http://127.0.0.1:8788. Ctrl+C stops it.

The site reads what the pipeline stores: the front page fills in as runs
find waves (an empty front page before the first run ends is expected).
Start with `READ_SOURCE=fixtures bun run local` to see the whole site on
sample data instead. Where the data lives, how to add a model, the
settings, the download that needs no clone, and what to do when something
is wrong: [docs/local-mode.md](docs/local-mode.md).

## Two ways to run

| Mode | Needs | Command |
| --- | --- | --- |
| Local, downloaded | one file from a GitHub release, no Bun or clone, once a release carries it; until then, build it with `bun run build:local` | `./breaker-delta` |
| Local, from source | Bun, no cloud account | `bun install && bun run local` |
| Cloudflare | Workers Paid account | see [docs/deploy-cloudflare.md](docs/deploy-cloudflare.md) |

The downloaded file (`release.yml` will publish one per OS for each `v*` tag)
starts the pipeline and the site together. No release carries it yet; see
"Without cloning" in [docs/local-mode.md](docs/local-mode.md) to build the
same file from a clone. It keeps its data in your user
data folder (`~/Library/Application Support/breaker-delta` on macOS,
`~/.local/share/breaker-delta` on Linux, `%LOCALAPPDATA%\breaker-delta` on
Windows), so it survives restarts whichever folder you start it from; set
`BD_DATA_DIR` to put it elsewhere. Run from source, the data stays in
`.bd-data/`.

The macOS file will not be signed. Once a release carries it, if macOS
refuses to open it after a browser download, clear the quarantine flag once:
`xattr -d com.apple.quarantine ./breaker-delta`.

Both modes run the same code. Local mode runs on Bun alone; Cloudflare is a
deployment adapter. See `docs/adr/0018-local-first-runtime.md`.

## Develop

```sh
bun install
bun run check      # typecheck + lint + tests + dependency-direction check
bun run probe      # M0 spike: which sources are reachable from this network
bun run local      # run the pipeline and the site on this machine, no Cloudflare tooling
```

## Layout

```
packages/contracts  Zod contracts (model calls, settings, read models for site and desk)
packages/core       Pure rules: independent sources, wave, wave height. No IO.
packages/db         Schema and migrations (D1 on Cloudflare, SQLite locally)
packages/fixtures   Fixture data and query layer behind the read contracts
packages/judge      Model provider chain (OpenAI-compatible HTTP)
packages/ports      Runtime ports (database, blobs, clock, runs) and adapter checks
apps/pipeline       Pipeline: app core plus local (Bun) and Cloudflare adapters
apps/web            Site and read-only API: app core plus adapters (stub until M3)
apps/local          Local launcher and model bridge
docs/adr            Architecture decisions, one per file
evals               Evaluation cases captured from real runs (from M2)
```

Read `AGENTS.md` before changing anything; it lists the invariants.

## License

Apache-2.0.
