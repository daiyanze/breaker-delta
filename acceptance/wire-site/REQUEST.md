# [wire-site] The site reads the content database, locally and on Cloudflare

## Why

Every datum the site's query layer needs has an owner and the site reads the content database

The decision and its contracts are in [ADR 0021](https://github.com/daiyanze/breaker-delta/blob/develop/docs/adr/0021-site-facts-in-the-database.md); the plan is `docs/plans/site-facts.yaml` (`wire-site`).

## What

ADR 0021, section 7. `handle` takes an opener of what the adapter has to
read, and calls it for every path but `/health` and one with no language
and no route (a line in `site.ts` answers that 404 first), never with
`READ_SOURCE=fixtures`;
`startSite({ dataDir })` reads the pipeline's file through
`readOnlyContent`; the launcher passes `dataDir` and `MODEL_DRIVER`;
the front page shows the fixture note only for the fixture layer
(`RouteContext.fixtures`, set in `select.ts`; it is unconditional today,
probe P21; `pages.test.ts` makes sites over fixtures itself and passes the
flag, and no snapshot changes); a database that cannot be read is a
plain 500 from `handle`, which catches what the opener and the
functions of `ReadQueries` throw and nothing else;
`bd-web` binds `DB` to `bd-content` at the top level. Its `previews`
block stays empty: #248 binds previews, and depends on this issue.
`READ_SOURCE=fixtures` serves fixtures whether or not there is a
database. Before the pipeline's first run: the placeholder with no file,
the fresh page on an empty database.

Update what is no longer true: the headers of `select.ts`,
`apps/web/src/core/site.ts` and `apps/web/src/core/purge.ts`, the `M3:` comment in
`apps/web/wrangler.jsonc`, and `docs/verify-local` (`README.md`,
`features/front-page.md`, `features/topic-page.md`,
`features/first-run.md`: `up` without `--fixtures` shows the run). `verify-local get` still prints
no page of such an instance.

Merging deploys nothing. The deploy that holds this issue makes the
production site show real scans; the owner approves it. The account is
on Workers Paid (owner, 2026-12-01), which the statements per page need
(ADR 0021, risks).

Protected path: `AGENTS.md` (the map's `apps/web` line: `queries`, and
that it reads the content database). The gate: `scripts/check-deps.ts`
(`select.ts` may reach `queries`).

## Acceptance criteria

- [ ] `bun test scripts/local-site.test.ts` passes. It starts `apps/local/start.ts` with `BD_SOURCES=fixtures`, `MODEL_DRIVER=fake` and `BD_TICK_SECONDS=3600` (the start-up tick only, as `local-full-run.ts`) on a data folder that holds only a migrated database whose settings store a time zone, Asia/Tokyo or America/Los_Angeles, in which it is between 03:00 and 20:59 (near midnight an edition has no classifieds, probe P20), waits for the first run, and checks: `/` is 200, has no `2.0 scaffold`, and neither it nor `/zh/` nor `/ja/` holds any of the three `fixture.note` strings (today all three do, probe P21); its `/topic/` links are the slugs of the topics that are `up` in `content.db`; each of those links is 200; every check of `readContractChecks` passes on a query layer over the same file, with every finished run's slot, every wave's slug and every group id in it as probes; `sources()` has the 20 groups of the list with its names, and `source(id)` answers for each; after `changeSettings` sets `classifiedsShown` to 2 the next `/` has 3 classified boxes (the site's own is one) and had more before; after it sets `siteName` the next `/` has it in `<title>`.
- [ ] `bun test apps/web/src/local/server.test.ts -t "before the pipeline"` passes: with a `dataDir` that has no file the site serves the placeholder and leaves the folder empty; with an empty migrated file it serves the fresh page, and `/`, `/zh/` and `/ja/` hold none of the three `fixture.note` strings; `stop()` closes the file; `READ_SOURCE=fixtures` with a `dataDir` serves the fixture set, with the note in each language.
- [ ] `bun test apps/web/src/local/server.test.ts -t "cannot be read"` passes: over a file with no tables, one whose stored settings the schema refuses, one that is not a database, and a directory named `content.db`, `/` is 500, `text/plain`, `no-store`, and its body holds no `select`, no file path and no stack; `/zh/nope` is 500 too, while `/health` is 200 and `/nope`, `/favicon.ico` and `/robots.txt` are 404 with no log line and the file not opened, in all four; with `READ_SOURCE=fixtures` `/` and `/health` are 200 and `/nope` is 404; the one log line is `[site] cannot read the database: ` and `SQLiteError SQLITE_ERROR`, `ZodError no code`, `SQLiteError SQLITE_NOTADB` and `SQLiteError SQLITE_CANTOPEN` in turn; once the directory, and once the file that is not a database, is replaced by a database, `/` is 200 with no restart; a route made to throw `TypeError` over a readable database rejects with that error and logs no such line. `worker.test.ts` has the same for a `DB` whose every call rejects (`Error no code`).
- [ ] `bun test apps/web/src/cloudflare/worker.test.ts -t "the database"` passes: with `DB` bound the page is made from statements sent to it, each one a SELECT; without it, the placeholder; with `READ_SOURCE=fixtures`, none is sent.
- [ ] `scripts/cloudflare-smoke.ts` binds one D1 database to both built Workers, runs the cron, and records `bd-web: the front page is from the database` as PASS; CI's `cloudflare` job is green.
- [ ] `fullRun` in `scripts/local-full-run.ts` also fetches `/` after the run, and `fullRunProblem` reports a placeholder; a test in `scripts/local-full-run.test.ts` gives it one and it is named. `spike-local.yml`, which calls it with `bun run local` and with the built executable, is green on Linux, macOS and Windows.
- [ ] `bun test scripts/wrangler-previews.test.ts` passes with a new test that `apps/web/wrangler.jsonc` binds `DB` to the database `apps/pipeline/wrangler.jsonc` binds and that its `previews` block binds nothing (`grep -n d1_databases apps/web/wrangler.jsonc` prints nothing today).
- [ ] verify-local, `up` without `--fixtures`: after the first run `get /` is 200 and its saved file has no `2.0 scaffold` (`grep -c '2.0 scaffold'` prints 0; today 1), and `get /topic/nope` is 404 "not found" (today the placeholder, 200).

## Depends on

- #321
- #325
- #326
- #137: the words for a site that stopped (owner, 2026-12-01)

---
_Generated by [Claude Code](https://claude.com/claude-code)_
