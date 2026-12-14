<p align="center">
  <img src="apps/web/public/icons/icon.svg" width="88" height="88" alt="">
</p>

<h1 align="center">Breaker Delta</h1>

<p align="center">
  <strong>News that independent sources agree on, checked again in public.</strong>
</p>

<p align="center">
  <a href="https://github.com/daiyanze/breaker-delta/releases/latest"><img src="https://img.shields.io/github/v/release/daiyanze/breaker-delta?color=14263B&label=release" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-C8351D" alt="Apache 2.0"></a>
  <a href="https://github.com/daiyanze/breaker-delta/actions/workflows/ci.yml"><img src="https://github.com/daiyanze/breaker-delta/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <img src="https://img.shields.io/badge/runs%20on-Bun%20or%20Cloudflare-1B55C0" alt="Runs on Bun or Cloudflare">
</p>

<p align="center">
  <a href="https://ai-tech.breakerdelta.com"><b>Read the AI and tech beat</b></a> ·
  <a href="https://docs.breakerdelta.com">Docs</a> ·
  <a href="#quickstart">Run your own</a> ·
  <a href="https://breakerdelta.com">breakerdelta.com</a>
  <br>
  Docs in <a href="https://docs.breakerdelta.com">English</a>,
  <a href="https://docs.breakerdelta.com/zh-hans/">中文</a> and
  <a href="https://docs.breakerdelta.com/ja/">日本語</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero-dark.png">
  <img src="docs/images/hero.png" alt="Breaker Delta: catch waves before they break. A lighthouse on a small island, a newsstand with a black cat asleep on top, and a gull carrying a letter.">
</picture>

Most feeds rank what is loud. Breaker Delta ranks what is confirmed.

Every hour it reads many independent sources. One item on one source is an
**echo**. When two or more independent sources carry the same story, the
echoes stack into a **wave**, and the wave gets a height. When a wave forms,
it locks one test that could prove it wrong. Fourteen days later that test is
checked against outside reporting, and the result goes on a public **track
record**, misses included.

It is open source, it looks like a newspaper, and you can run your own on a
laptop with no cloud account.

## How it decides

- **Code decides, the model writes.** Whether a topic is a wave, how high it
  is and where it ranks are computed by plain code. A language model only
  groups echoes and writes the summary.
- **Sources, not URLs.** A summary cites echoes by ID. Code turns IDs into
  links, so a model can never invent a source or a link.
- **Independent means independent.** A group of sites fetched together, such
  as many official blogs, counts as one source.
- **Nothing is edited in place.** A new summary, a correction or a withdrawal
  is a new record, shown on the Changes page. A test is locked, with a hash
  of its text, the hour its wave forms.

## What you get

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/front-page-dark.png">
        <img src="docs/images/front-page.png" alt="The front page: the index of waves by height, the tallest wave and the newsstand">
      </picture>
      <p><b>A front page ranked by wave height.</b> Every run is an edition. The index on the left lists every wave that is up; heights rise with new sources and fade with time.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/topic-page.png" alt="A topic page: the wave's height, its independent sources and its echoes">
      <p><b>A page for every wave.</b> Its summary, its height over time, each independent source and every echo, linked to where it was published.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/track-record.png" alt="The track record: the hit rate and one mark for every wave so far">
      <p><b>A track record that can go down.</b> Each test is checked 14 days later, a person confirms the verdict, and the hit rate counts every miss.</p>
    </td>
    <td width="50%" valign="top">
      <p align="center"><img src="docs/images/front-page-phone.png" width="210" alt="The front page on a phone"></p>
      <p><b>Built for reading.</b> Tide Paper, the project's own design system: newsprint type, light and dark themes, at home on a phone. English, Chinese and Japanese out of the box.</p>
    </td>
  </tr>
</table>

Also in the box:

- **Follow it your way.** An Atom feed per language, a daily or weekly email,
  search across waves, echoes and sources, and a read-only JSON API at
  `/api/v1` with no key.
- **A desk for the editor.** Set up sources, models and email at `/admin`,
  confirm verdicts, and correct or withdraw a summary.
- **Bring your own model.** Any endpoint that speaks the OpenAI chat API, in
  a chain that falls back to the next when one fails. Skip the summary model
  and the site shows headlines only.
- **Runs where you want.** One downloaded file on your computer, a server
  you keep, or your own Cloudflare account. The same code in all three.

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

Open http://127.0.0.1:8788. Ctrl+C stops it. The first run waits for you to
finish setup on the desk (http://127.0.0.1:8788/admin): your site's name, a
summary model or headlines only, the sources, then the first scan. The front
page fills in as runs find waves.

To see the whole site at once on sample data, start it with
`READ_SOURCE=fixtures bun run local`.

**No Bun, no clone?** Download the file for your system from the latest
[release](https://github.com/daiyanze/breaker-delta/releases/latest) and run
it. It starts the pipeline and the site together and keeps its data in your
user data folder ([details](docs/guide/en/running.md)). The macOS file is not
signed; if macOS refuses to open it, run
`xattr -d com.apple.quarantine ./breaker-delta` once.

## Run your own

An instance is a pipeline, which reads the sources every hour and decides
which topics are waves, and a site with a desk at `/admin`. Everything it
does comes from settings you change on the desk.

| Where | What it costs | Who can read it | Guide |
| --- | --- | --- | --- |
| Your computer | Nothing | Only you | [Running](docs/guide/en/running.md) |
| A server you keep | The server | Anyone | [Self-hosting](docs/guide/en/self-hosting.md) |
| Cloudflare | The Workers Paid plan | Anyone | [Deploying to Cloudflare](docs/guide/en/cloudflare.md) |

1. Start it in one of the three places above.
2. Finish setup on the desk: who can open it, your site's name, which model
   writes the summaries, which sources to read.
3. Make it yours: `timeZone`, `languages`, `canonicalOrigin`,
   `sourceRepository` (your fork, if you changed the code), `privacyEmail`
   and `correctionsEmail`.
4. Turn on email (SMTP, or Cloudflare Email Sending) if readers should be
   able to subscribe.

Your site needs a name of its own. Setup will not accept "Breaker Delta":
the code is yours to run and change, the name, the logo and the cat mascots are not (see
[License](#license)). "Powered by Breaker Delta" is fine.

The full guide is at [docs.breakerdelta.com](https://docs.breakerdelta.com),
and its pages live in this repository under `docs/guide/<lang>/`:
[the desk](docs/guide/en/desk.md), [settings](docs/guide/en/settings.md),
[models](docs/guide/en/models.md), [the API](docs/guide/en/api.md) and
[how it fits together](docs/guide/en/architecture.md).

## Develop

```sh
bun install
bun run check      # typecheck, lint, tests, dependency and UI rules
bun run local      # the pipeline and the site on this machine
bun run landing    # the landing page, on port 8790
bun run docs       # the docs site, on port 8791
bun run probe      # which sources this network can reach
```

After editing a page under `docs/guide/`, run
`bun apps/docs/scripts/generate-content.ts`; a test fails when the docs
site's content is stale. `bun apps/web/scripts/readme-screens.ts` takes the
pictures in this README again (after `bun run ui:browser` once).

<details>
<summary>Repository layout</summary>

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
evals               Evaluation cases captured from real runs
```

Local mode runs on Bun alone; Cloudflare is a deployment adapter
([ADR 0018](docs/adr/0018-local-first-runtime.md)). Contributor detail is in
[docs/local-mode.md](docs/local-mode.md) and
[docs/deploy-cloudflare.md](docs/deploy-cloudflare.md).

</details>

## Contributing

Issues and pull requests are welcome. Branch from `develop`, run
`bun run check` before you open a pull request, and read
[CONTRIBUTING.md](CONTRIBUTING.md) first. [AGENTS.md](AGENTS.md) lists the
rules that keep the site honest; they apply to people and coding agents
alike.

Which sources would you add? What would make you trust, or distrust, a wave?
[Open an issue](https://github.com/daiyanze/breaker-delta/issues).

## License

The code is [Apache-2.0](LICENSE); see also [NOTICE](NOTICE). The name
"Breaker Delta", the logo and the cat mascots are trademarks and are not
covered by the licence: see
[TRADEMARKS.md](TRADEMARKS.md).
