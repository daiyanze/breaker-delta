---
title: How it works.
summary: The steps of a run, the rules the code keeps, and where each part lives in the repository.
updated: 2026-12-13
nav: How it works
group: reference
order: 31
---

## One run

The pipeline runs every 60 minutes by default (setting
`runIntervalMinutes`). A run is a fixed list of steps, in order:

| Step | What it does |
| --- | --- |
| sources, scan, ingest | Writes the source list, fetches every source, and stores each new item as an echo |
| assign | A model proposes which topic each new echo belongs to; code checks the answer |
| compute | Code decides which topics are waves, their heights and their ranks, and writes the board |
| publish-board, changes | Refreshes the site's pages and records what changed |
| select, enrich | Picks the waves due a summary, within the run's budget, and fetches their evidence pages |
| summarize, validate, commit | A model drafts summaries and translations; code checks them, then publishes them |
| review | Proposes verdicts on tests that have come due |
| publish, mail | Refreshes the pages again, and sends the day's email once mail is on |
| forget, retention | Removes what the retention settings say to remove |

Each step is recorded as it finishes, so a run that stops resumes where it
stopped, and the desk can run a slot's missing steps again
([The desk](desk.md#scans)).

A model that fails does not fail the run: its echoes wait for the next
run's assign, its wave for the next summary. Compute and the board do not
depend on a model at all.

## The rules the code keeps

- **Code decides.** Whether a topic is a wave, its height, its rank and
  when its test is due are computed by code. A model never outputs them.
- **Sources are referenced, never written.** A model refers to echoes by
  their ids; code maps ids to addresses. No address or source name a model
  wrote is stored or shown.
- **Independent sources are counted per fetch group.** Many official blogs
  in one group count as one source.
- **Nothing published is edited.** A new summary, a correction or a
  withdrawal is a new record next to the old one.
- **A test is fixed when the wave forms.** Its text is stored once with a
  hash, and a verdict is never edited in place.
- **Fetched text is data.** It reaches only model calls that have no
  tools.
- **One writer.** Only the pipeline writes the content database; the site
  only reads it.
- **Settings, not constants.** Thresholds, intervals and budgets are
  settings with defaults ([Settings](settings.md)).

## Where it lives

The code is one repository,
[daiyanze/breaker-delta](https://github.com/daiyanze/breaker-delta):

- `apps/pipeline`: the runs, the only writer.
- `apps/web`: the site, the read API and the desk.
- `apps/local`: the program for your machine, and the bridge to your own
  model.
- `packages/core`: the rules above, as pure functions with tests.
- `packages/contracts`: the shapes of every record and answer.
- `packages/db`: the schema and its migrations, the same for D1 and SQLite.
- `packages/ui`: the design system every page is built from.

Each app has a core that uses only standard web APIs, and one adapter for
your machine and one for Cloudflare, so the same code runs in both places
([Self-hosting](self-hosting.md)).
