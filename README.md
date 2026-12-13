# Breaker Delta

Catch waves before they break. Breaker Delta collects **echoes** (individual
items from many independent sources), stacks echoes about the same topic, and
calls it a **wave** once at least two independent sources agree. Every wave is
checked again 14 days later, and the track record is public.

Read it at [ai-tech.breakerdelta.com](https://ai-tech.breakerdelta.com),
or run your own: the docs at
[doc.breakerdelta.com](https://doc.breakerdelta.com) explain how to read it
and how to host it, in English, Chinese and Japanese.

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
finish the setup on the desk (http://127.0.0.1:8788/admin): your site's
name, a summary provider or titles only, the sources, then the first scan.

The site reads what the pipeline stores: the front page fills in as runs
find waves (an empty front page before the first run ends is expected).
Start with `READ_SOURCE=fixtures bun run local` to see the whole site on
sample data instead.

With no clone and no Bun, download the file for your system from the newest
[release](https://github.com/daiyanze/breaker-delta/releases) instead.

## Self-hosting

An instance is a pipeline, which scans the sources every hour and decides
which topics are waves, and a site with a desk at `/admin`, where you set
it up. Everything it does comes from settings you change on the desk.

1. Start it: on your computer, on a server you keep, or on your own
   Cloudflare account (table below).
2. Finish first-run setup on the desk: who can open it, what your
   site is called, which model writes the summaries (or headlines only),
   which sources to read.
3. Make it yours: `siteName`, `timeZone`, `languages`, `canonicalOrigin`,
   `sourceRepository` (your fork, if you changed the code),
   `privacyEmail` and `correctionsEmail`.
4. Turn on email (SMTP, or Cloudflare Email Sending) if readers should be
   able to subscribe.

The guide has each step. Its pages are in this repository under
`docs/guide/<lang>/` (`bun run docs` serves them locally):

- [Self-hosting](docs/guide/en/self-hosting.md): choosing where it runs, a
  server behind a reverse proxy, backups and upgrades.
- [Running](docs/guide/en/running.md): the downloaded program, its data
  folder and environment variables.
- [Deploying to Cloudflare](docs/guide/en/cloudflare.md): the Workers, the
  databases, email, GitHub Actions and your own domain.
- [The desk](docs/guide/en/desk.md), [Settings](docs/guide/en/settings.md)
  and [Models](docs/guide/en/models.md).

Contributor detail is in [docs/local-mode.md](docs/local-mode.md) and
[docs/deploy-cloudflare.md](docs/deploy-cloudflare.md).

## Ways to run

| Mode | Needs | Command |
| --- | --- | --- |
| Local, downloaded | one file from a GitHub release, no Bun or clone | `./breaker-delta` |
| Local, from source | Bun, no cloud account | `bun install && bun run local` |
| Your server | the downloaded file and a reverse proxy | see [the guide](docs/guide/en/self-hosting.md) |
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
bun run probe      # which sources are reachable from this network
bun run local      # run the pipeline and the site on this machine, no Cloudflare tooling
bun run docs       # the docs site, on port 8791
```

After editing a page under `docs/guide/`, run
`bun apps/docs/scripts/generate-content.ts`; a test fails when the docs
site's content is stale.

## Layout

```
packages/contracts  Zod contracts (model calls, settings, read models for site and desk)
packages/core       Pure rules: independent sources, wave, wave height. No IO.
packages/db         Schema and migrations (D1 on Cloudflare, SQLite locally)
packages/private-db The mailing list's database, apart from the content
packages/fixtures   Fixture data and query layer behind the read contracts
packages/queries    The read query layer the site and the emails read through
packages/judge      Model provider chain (OpenAI-compatible HTTP)
packages/ports      Runtime ports (database, blobs, clock, runs) and adapter checks
packages/ui         Tide Paper: tokens, components and the server renderer
packages/mail       The emails (React Email, rendered on the server)
apps/pipeline       Pipeline, the only writer: app core plus local (Bun) and Cloudflare adapters
apps/web            Site, desk and read-only API: app core plus adapters
apps/local          Local launcher and model bridge
apps/landing        The official landing page (not part of an instance)
apps/docs           The docs site, built from docs/guide (not part of an instance)
docs/guide          The user guide, in en, zh and ja
docs/adr            Architecture decisions, one per file
evals               Evaluation cases captured from real runs (from M2)
```

Read `AGENTS.md` before changing anything; it lists the invariants.

## Contributing

Issues and pull requests are welcome. Branch from `develop`, run
`bun run check` before you open a pull request, and read
[CONTRIBUTING.md](CONTRIBUTING.md) first.

## License

Apache-2.0. See [LICENSE](LICENSE). The name, the logo and the mascots
are trademarks and are not covered by the licence: see
[TRADEMARKS.md](TRADEMARKS.md).
