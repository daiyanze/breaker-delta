# Breaker Delta

Catch waves before they break. Breaker Delta collects **echoes** (individual
items from many independent sources), stacks echoes about the same topic, and
calls it a **wave** once at least two independent sources agree. Every wave is
checked again 14 days later, and the track record is public.

> Status: 2.0 rewrite, before launch (milestone M6). Local mode runs the
> whole pipeline and site on your machine.

![The front page: the latest edition, the tallest wave and the index of waves by height](docs/images/front-page.png)

![A topic page: the wave's height, its independent sources, its echoes and what changed](docs/images/topic-page.png)

The pictures are local mode on sample data (`READ_SOURCE=fixtures`);
`bun apps/web/scripts/readme-screens.ts` takes them again (after
`bun run ui:browser` once, for headless Chromium).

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

Open http://127.0.0.1:8788. Ctrl+C stops it. The first run waits until you
finish the setup on the desk (http://127.0.0.1:8788/admin): a summary
provider or titles only, the sources, then the first scan.

The site reads what the pipeline stores: the front page fills in as runs
find waves (an empty front page before the first run ends is expected).
Start with `READ_SOURCE=fixtures bun run local` to see the whole site on
sample data instead.

With no clone and no Bun, download the file for your system from the newest
[release](https://github.com/daiyanze/breaker-delta/releases) instead.
Running your own instance is explained in the guide (the docs site's
pages, `bun run docs` locally): [running](docs/guide/en/running.md),
[the desk](docs/guide/en/desk.md), [settings](docs/guide/en/settings.md),
[models](docs/guide/en/models.md) and
[Cloudflare](docs/guide/en/cloudflare.md). Contributor detail is in
[docs/local-mode.md](docs/local-mode.md).

## Two ways to run

| Mode | Needs | Command |
| --- | --- | --- |
| Local, downloaded | one file from a GitHub release, no Bun or clone | `./breaker-delta` |
| Local, from source | Bun, no cloud account | `bun install && bun run local` |
| Cloudflare | Workers Paid account | see [the guide](docs/guide/en/cloudflare.md) |

The downloaded file (one per OS on each release from now on; v1.0.0 and
v1.1.0 were recorded after they shipped and carry none) starts the pipeline
and the site together; `bun run build:local` builds the same file from a
clone. It keeps its data in your user
data folder (`~/Library/Application Support/breaker-delta` on macOS,
`~/.local/share/breaker-delta` on Linux, `%LOCALAPPDATA%\breaker-delta` on
Windows), so it survives restarts whichever folder you start it from; set
`BD_DATA_DIR` to put it elsewhere. Run from source, the data stays in
`.bd-data/`.

The macOS file is not signed. If macOS refuses to open it after a browser
download, clear the quarantine flag once:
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
apps/web            Site and read-only API: app core plus adapters
apps/local          Local launcher and model bridge
docs/adr            Architecture decisions, one per file
evals               Evaluation cases captured from real runs (from M2)
```

Read `AGENTS.md` before changing anything; it lists the invariants.

## Contributing

Issues and pull requests are welcome. Branch from `develop`, run
`bun run check` before you open a pull request, and read
[CONTRIBUTING.md](CONTRIBUTING.md) first.

## License

Apache-2.0. See [LICENSE](LICENSE).
