# Coverage: wire-site

- not covered: Every datum the site's query layer needs has an owner and the site reads the content database
- not covered: The decision and its contracts are in ADR 0021; the plan is `docs/plans/site-facts.yaml` (`wire-site`).
- not verified: `handle` takes an opener of what the adapter has to read, and calls it for every path but `/health` and one with no language and no route (a line in `site.ts` answers that 404 first), never with `READ_SOURCE=fixtures`. (checks 3 and 4 see the file not opened, and no statement sent, on those paths; they cannot see where in the code the 404 is answered)
- not verified: `startSite({ dataDir })` reads the pipeline's file through `readOnlyContent`. (checks 1 to 3 see the site read the file, never make it, and release it on `stop()`; not which function opens it)
- not covered: the launcher passes `dataDir` and `MODEL_DRIVER` (check 1 sees `dataDir` take effect; nothing sees what `MODEL_DRIVER` changes on the site, such as `summariesEnabled`)
- not verified: the front page shows the fixture note only for the fixture layer (`RouteContext.fixtures`, set in `select.ts`). (checks 1, 2 and 4 see the note on fixture pages and not on database pages; not the field)
- not covered: `pages.test.ts` makes sites over fixtures itself and passes the flag, and no snapshot changes
- not verified: a database that cannot be read is a plain 500 from `handle`, which catches what the opener and the functions of `ReadQueries` throw and nothing else. (check 3 sees four unreadable files, a rejecting D1 and a route's own `TypeError`; not each of the eleven functions)
- not covered: Its `previews` block stays empty: #248 binds previews, and depends on this issue. (check 7 sees the block bind nothing; the link to #248 is not checked)
- not covered: Update what is no longer true: the headers of `select.ts`, `apps/web/src/core/site.ts` and `apps/web/src/core/purge.ts`, the `M3:` comment in `apps/web/wrangler.jsonc`, and `docs/verify-local` (`README.md`, `features/front-page.md`, `features/topic-page.md`, `features/first-run.md`: `up` without `--fixtures` shows the run). (check 8 sees what `up` shows, not what the files say)
- not covered: Merging deploys nothing. The deploy that holds this issue makes the production site show real scans; the owner approves it.
- not covered: The account is on Workers Paid (owner, 2026-12-01), which the statements per page need (ADR 0021, risks).
- not covered: Protected path: `AGENTS.md` (the map's `apps/web` line: `queries`, and that it reads the content database).
- not covered: The gate: `scripts/check-deps.ts` (`select.ts` may reach `queries`).
- not verified: `worker.test.ts` has the same for a `DB` whose every call rejects (`Error no code`). (check 3 proves the Worker's behaviour itself and only greps `worker.test.ts` for the case)
- not verified: CI's `cloudflare` job is green. (check 5 runs the job's own build and smoke commands on this machine, not CI)
- not verified: `spike-local.yml`, which calls it with `bun run local` and with the built executable, is green on Linux, macOS and Windows. (check 6 runs `fullRun` with Bun on this machine only)
- not covered: Depends on #321, #325, #326, #137.
