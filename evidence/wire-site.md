# Evidence: wire-site

**blocked: see BLOCKED.md** · 8 of 11 checks pass · head c1e0aab8+changes · plan 51f2ed3 · lock 24f3941b455e
2026-12-05T09:25:37.838Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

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

Findings: 3 kept as checks, 0 dropped (the check passed)

## Request

> # [wire-site] The site reads the content database, locally and on Cloudflare
> 
> ## Why
> 
> Every datum the site's query layer needs has an owner and the site reads the content database
> 
> The decision and its contracts are in [ADR 0021](https://github.com/daiyanze/breaker-delta/blob/develop/docs/adr/0021-site-facts-in-the-database.md); the plan is `docs/plans/site-facts.yaml` (`wire-site`).
> 
> ## What
> 
> ADR 0021, section 7. `handle` takes an opener of what the adapter has to
> read, and calls it for every path but `/health` and one with no language
> and no route (a line in `site.ts` answers that 404 first), never with
> `READ_SOURCE=fixtures`;
> `startSite({ dataDir })` reads the pipeline's file through
> `readOnlyContent`; the launcher passes `dataDir` and `MODEL_DRIVER`;
> the front page shows the fixture note only for the fixture layer
> (`RouteContext.fixtures`, set in `select.ts`; it is unconditional today,
> probe P21; `pages.test.ts` makes sites over fixtures itself and passes the
> flag, and no snapshot changes); a database that cannot be read is a
> plain 500 from `handle`, which catches what the opener and the
> functions of `ReadQueries` throw and nothing else;
> `bd-web` binds `DB` to `bd-content` at the top level. Its `previews`
> block stays empty: #248 binds previews, and depends on this issue.
> `READ_SOURCE=fixtures` serves fixtures whether or not there is a
> database. Before the pipeline's first run: the placeholder with no file,
> the fresh page on an empty database.
> 
> Update what is no longer true: the headers of `select.ts`,
> `apps/web/src/core/site.ts` and `apps/web/src/core/purge.ts`, the `M3:` comment in
> `apps/web/wrangler.jsonc`, and `docs/verify-local` (`README.md`,
> `features/front-page.md`, `features/topic-page.md`,
> `features/first-run.md`: `up` without `--fixtures` shows the run). `verify-local get` still prints
> no page of such an instance.
> 
> Merging deploys nothing. The deploy that holds this issue makes the
> production site show real scans; the owner approves it. The account is
> on Workers Paid (owner, 2026-12-01), which the statements per page need
> (ADR 0021, risks).
> 
> Protected path: `AGENTS.md` (the map's `apps/web` line: `queries`, and
> that it reads the content database). The gate: `scripts/check-deps.ts`
> (`select.ts` may reach `queries`).
> 
> ## Acceptance criteria
> 
> - [ ] `bun test scripts/local-site.test.ts` passes. It starts `apps/local/start.ts` with `BD_SOURCES=fixtures`, `MODEL_DRIVER=fake` and `BD_TICK_SECONDS=3600` (the start-up tick only, as `local-full-run.ts`) on a data folder that holds only a migrated database whose settings store a time zone, Asia/Tokyo or America/Los_Angeles, in which it is between 03:00 and 20:59 (near midnight an edition has no classifieds, probe P20), waits for the first run, and checks: `/` is 200, has no `2.0 scaffold`, and neither it nor `/zh/` nor `/ja/` holds any of the three `fixture.note` strings (today all three do, probe P21); its `/topic/` links are the slugs of the topics that are `up` in `content.db`; each of those links is 200; every check of `readContractChecks` passes on a query layer over the same file, with every finished run's slot, every wave's slug and every group id in it as probes; `sources()` has the 20 groups of the list with its names, and `source(id)` answers for each; after `changeSettings` sets `classifiedsShown` to 2 the next `/` has 3 classified boxes (the site's own is one) and had more before; after it sets `siteName` the next `/` has it in `<title>`.
> - [ ] `bun test apps/web/src/local/server.test.ts -t "before the pipeline"` passes: with a `dataDir` that has no file the site serves the placeholder and leaves the folder empty; with an empty migrated file it serves the fresh page, and `/`, `/zh/` and `/ja/` hold none of the three `fixture.note` strings; `stop()` closes the file; `READ_SOURCE=fixtures` with a `dataDir` serves the fixture set, with the note in each language.
> - [ ] `bun test apps/web/src/local/server.test.ts -t "cannot be read"` passes: over a file with no tables, one whose stored settings the schema refuses, one that is not a database, and a directory named `content.db`, `/` is 500, `text/plain`, `no-store`, and its body holds no `select`, no file path and no stack; `/zh/nope` is 500 too, while `/health` is 200 and `/nope`, `/favicon.ico` and `/robots.txt` are 404 with no log line and the file not opened, in all four; with `READ_SOURCE=fixtures` `/` and `/health` are 200 and `/nope` is 404; the one log line is `[site] cannot read the database: ` and `SQLiteError SQLITE_ERROR`, `ZodError no code`, `SQLiteError SQLITE_NOTADB` and `SQLiteError SQLITE_CANTOPEN` in turn; once the directory, and once the file that is not a database, is replaced by a database, `/` is 200 with no restart; a route made to throw `TypeError` over a readable database rejects with that error and logs no such line. `worker.test.ts` has the same for a `DB` whose every call rejects (`Error no code`).
> - [ ] `bun test apps/web/src/cloudflare/worker.test.ts -t "the database"` passes: with `DB` bound the page is made from statements sent to it, each one a SELECT; without it, the placeholder; with `READ_SOURCE=fixtures`, none is sent.
> - [ ] `scripts/cloudflare-smoke.ts` binds one D1 database to both built Workers, runs the cron, and records `bd-web: the front page is from the database` as PASS; CI's `cloudflare` job is green.
> - [ ] `fullRun` in `scripts/local-full-run.ts` also fetches `/` after the run, and `fullRunProblem` reports a placeholder; a test in `scripts/local-full-run.test.ts` gives it one and it is named. `spike-local.yml`, which calls it with `bun run local` and with the built executable, is green on Linux, macOS and Windows.
> - [ ] `bun test scripts/wrangler-previews.test.ts` passes with a new test that `apps/web/wrangler.jsonc` binds `DB` to the database `apps/pipeline/wrangler.jsonc` binds and that its `previews` block binds nothing (`grep -n d1_databases apps/web/wrangler.jsonc` prints nothing today).
> - [ ] verify-local, `up` without `--fixtures`: after the first run `get /` is 200 and its saved file has no `2.0 scaffold` (`grep -c '2.0 scaffold'` prints 0; today 1), and `get /topic/nope` is 404 "not found" (today the placeholder, 200).
> 
> ## Depends on
> 
> - #321
> - #325
> - #326
> - #137: the words for a site that stopped (owner, 2026-12-01)
> 
> ---
> _Generated by [Claude Code](https://claude.com/claude-code)_

## Not passed

### 3-cannot-be-read.sh: FAIL (1)

Before, at the lock (1):
```
at <anonymous> (/Users/daiyanze/Documents/work/bd-wt-327/acceptance/wire-site/wire-site.behaviour.ts:469:36)
(fail) cannot be read > a route's own TypeError over a readable database is thrown on, with no such log line [5.59ms]
487 |     };
488 |     const DB = { prepare: () => statement, batch: fail, exec: fail, dump: fail };
489 |     const logs = captureLogs();
490 |     try {
491 |       const res = await worker.fetch(new Request("https://bd.test/"), { DB });
492 |       expect(res.status).toBe(500);
                               ^
error: expect(received).toBe(expected)
Expected: 500
Received: 200
      at <anonymous> (/Users/daiyanze/Documents/work/bd-wt-327/acceptance/wire-site/wire-site.behaviour.ts:492:26)
(fail) cannot be read > the Worker: a DB whose every call rejects is a plain 500 and logs Error no code [1.10ms]
 0 pass
 6 filtered out
 6 fail
 29 expect() calls
Ran 6 tests across 1 file. [345.00ms]
FAIL: acceptance behaviour "cannot be read"
```
Now (1):
```
at <anonymous> (/Users/daiyanze/Documents/work/bd-wt-327/acceptance/wire-site/wire-site.behaviour.ts:409:54)
(fail) cannot be read > a directory named content.db: a plain 500 for pages, one log line, the rest as usual [3.28ms]
464 |     };
465 |     const logs = captureLogs();
466 |     try {
467 |       const data = { db: () => sqliteDatabase(sqlite), clock: { now: () => Date.now() } };
468 |       const answer = (handle as Any)(new Request("http://bd.test/"), {}, data);
469 |       await expect(answer).rejects.toBe(planted);
                                         ^
error: expect(received).rejects.toBe(expected)
Expected promise that rejects
Received promise that resolved: Promise { <resolved> }
      at <anonymous> (/Users/daiyanze/Documents/work/bd-wt-327/acceptance/wire-site/wire-site.behaviour.ts:469:36)
(fail) cannot be read > a route's own TypeError over a readable database is thrown on, with no such log line [6.73ms]
 1 pass
 6 filtered out
 5 fail
 22 expect() calls
Ran 6 tests across 1 file. [206.00ms]
FAIL: acceptance behaviour "cannot be read"
```

### 8-verify-local-up.sh: FAIL (1)

Before, at the lock (1):
```
FAIL: get /'s saved file holds '2.0 scaffold' (1)
```
Now (1):
```
FAIL: get /topic/nope's saved body is not 'not found': <!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>Not found · Breaker Delta</title><script>try{var t=localStorage
```

### 9-cannot-be-read-amended.sh: FAIL (1)

Before, at the lock (1):
```
Received promise that resolved: Promise { <resolved> }
      at <anonymous> (/private/var/folders/h8/8vx5x81j5nsbvqvhqbkp104w0000gn/T/wire-site-9-4mUrqv/amended-cannot-be-read.test.ts:228:36)
(fail) cannot be read, as amended > a route's own TypeError over a readable database is thrown on, with no such log line [4.79ms]
246 |     };
247 |     const DB = { prepare: () => statement, batch: fail, exec: fail, dump: fail };
248 |     const logs = captureLogs();
249 |     try {
250 |       const res = await worker.fetch(new Request("https://bd.test/"), { DB });
251 |       expect(res.status).toBe(500);
                               ^
error: expect(received).toBe(expected)
Expected: 500
Received: 200
      at <anonymous> (/private/var/folders/h8/8vx5x81j5nsbvqvhqbkp104w0000gn/T/wire-site-9-4mUrqv/amended-cannot-be-read.test.ts:251:26)
(fail) cannot be read, as amended > the Worker: a DB whose every call rejects is a plain 500 and logs Error no code [0.92ms]
 0 pass
 6 fail
 25 expect() calls
Ran 6 tests across 1 file. [211.00ms]
FAIL: acceptance behaviour "cannot be read, as amended"
```
Now (1):
```
bun test v1.4.2 (50a8a8387)
../../../../../private/var/folders/h8/8vx5x81j5nsbvqvhqbkp104w0000gn/T/wire-site-9-lYlNAB/amended-cannot-be-read.test.ts:
223 |     };
224 |     const logs = captureLogs();
225 |     try {
226 |       const data = { db: () => sqliteDatabase(sqlite), clock: { now: () => Date.now() } };
227 |       const answer = (handle as Any)(new Request("http://bd.test/"), {}, data);
228 |       await expect(answer).rejects.toBe(planted);
                                         ^
error: expect(received).rejects.toBe(expected)
Expected promise that rejects
Received promise that resolved: Promise { <resolved> }
      at <anonymous> (/private/var/folders/h8/8vx5x81j5nsbvqvhqbkp104w0000gn/T/wire-site-9-lYlNAB/amended-cannot-be-read.test.ts:228:36)
(fail) cannot be read, as amended > a route's own TypeError over a readable database is thrown on, with no such log line [6.39ms]
 5 pass
 1 fail
 60 expect() calls
Ran 6 tests across 1 file. [396.00ms]
FAIL: acceptance behaviour "cannot be read, as amended"
```

## Project tests: pass

`bun test`

## Passed

### 1-local-site.sh: pass

Before, at the lock (1):
```
bun test v1.4.2 (50a8a8387)
acceptance/wire-site/wire-site.behaviour.ts:
37 |   if (!page.includes(text))
38 |     throw new Error(`the page does not hold "${text}": ${page.slice(0, 160)}`);
39 | }
40 | /** A page does not hold `text`. */
41 | function lacks(page: string, text: string): void {
42 |   if (page.includes(text)) throw new Error(`the page holds "${text}"`);
                                          ^
error: the page holds "2.0 scaffold"
      at lacks (/Users/daiyanze/Documents/work/bd-wt-327/acceptance/wire-site/wire-site.behaviour.ts:42:38)
      at <anonymous> (/Users/daiyanze/Documents/work/bd-wt-327/acceptance/wire-site/wire-site.behaviour.ts:202:7)
(fail) the launcher's site reads the content database > after the first run: the run, not the placeholder or the fixture note; the waves' pages; the settings [1351.54ms]
 0 pass
 11 filtered out
 1 fail
 2 expect() calls
Ran 1 test across 1 file. [1.71s]
FAIL: acceptance behaviour "the launcher's site reads the content database"
```
Now (0):
```
PASS: apps/local/start.ts on a migrated database (day zone, fixture sources, fake model): after the first run / is 200 with no scaffold and no fixture note in en, zh or ja, links exactly the up topics (each 200), the contract checks pass on the file, sources() holds the 20 listed groups, classifiedsShown 2 gives 3 boxes and siteName reaches <title>; scripts/local-site.test.ts passes
```

### 2-before-the-pipeline.sh: pass

Before, at the lock (1):
```
bun test v1.4.2 (50a8a8387)
acceptance/wire-site/wire-site.behaviour.ts:
37 |   if (!page.includes(text))
38 |     throw new Error(`the page does not hold "${text}": ${page.slice(0, 160)}`);
39 | }
40 | /** A page does not hold `text`. */
41 | function lacks(page: string, text: string): void {
42 |   if (page.includes(text)) throw new Error(`the page holds "${text}"`);
                                          ^
error: the page holds "2.0 scaffold"
      at lacks (/Users/daiyanze/Documents/work/bd-wt-327/acceptance/wire-site/wire-site.behaviour.ts:42:38)
      at <anonymous> (/Users/daiyanze/Documents/work/bd-wt-327/acceptance/wire-site/wire-site.behaviour.ts:306:7)
(fail) before the pipeline > an empty migrated file: the fresh page with no note in any language; stop() closes the file [12.09ms]
 2 pass
 9 filtered out
 1 fail
 4 expect() calls
Ran 3 tests across 1 file. [286.00ms]
FAIL: acceptance behaviour "before the pipeline"
```
Now (0):
```
PASS: startSite({ dataDir }) serves the placeholder with no file and leaves the folder empty, the fresh page with no fixture note in en/zh/ja on an empty migrated file, releases the file on stop(), and fixtures with the note in each language under READ_SOURCE=fixtures; server.test.ts -t "before the pipeline" passes
```

### 4-worker-database.sh: pass

Before, at the lock (1):
```
bun test v1.4.2 (50a8a8387)
acceptance/wire-site/wire-site.behaviour.ts:
37 |   if (!page.includes(text))
38 |     throw new Error(`the page does not hold "${text}": ${page.slice(0, 160)}`);
39 | }
40 | /** A page does not hold `text`. */
41 | function lacks(page: string, text: string): void {
42 |   if (page.includes(text)) throw new Error(`the page holds "${text}"`);
                                          ^
error: the page holds "2.0 scaffold"
      at lacks (/Users/daiyanze/Documents/work/bd-wt-327/acceptance/wire-site/wire-site.behaviour.ts:42:38)
      at <anonymous> (/Users/daiyanze/Documents/work/bd-wt-327/acceptance/wire-site/wire-site.behaviour.ts:584:7)
(fail) the database on the Worker > with DB bound the page is from SELECTs sent to it; without, the placeholder; with fixtures, none sent [433.56ms]
 0 pass
 11 filtered out
 1 fail
 2 expect() calls
Ran 1 test across 1 file. [628.00ms]
FAIL: acceptance behaviour "the database on the Worker"
```
Now (0):
```
PASS: bd-web's fetch with a migrated D1 bound as DB makes the page (not the placeholder) from statements sent to it, every one a SELECT; with no DB the placeholder; with READ_SOURCE=fixtures no statement is sent; worker.test.ts -t "the database" passes
```

### 5-cloudflare-smoke.sh: pass

Before, at the lock (1):
```
[wire-site] FAIL bd-web's wrangler.jsonc binds DB to the database bd-pipeline binds: null
[wire-site] FAIL: bd-web binds no DB
FAIL: the built bd-web does not read the D1 database the built bd-pipeline writes
```
Now (0):
```
PASS: both Workers built by wrangler, each with its own wrangler.jsonc D1 binding on one database: after the cron bd-web's front page is 200, not the placeholder or fixtures, and shows a site name stored afterwards; scripts/cloudflare-smoke.ts passes and records 'bd-web: the front page is from the database' as PASS
```

### 6-full-run-front-page.sh: pass

Before, at the lock (1):
```
bun test v1.4.2 (50a8a8387)
acceptance/wire-site/wire-site.behaviour.ts:
613 |       timeoutSeconds: 60,
614 |     });
615 |     // The run itself is whole: only the site is wrong.
616 |     expect(result.status).toBe("done");
617 |     const problem = fullRunProblem(result as Any);
618 |     expect(problem).not.toBeNull();
                              ^
error: expect(received).not.toBeNull()
Received: null
      at <anonymous> (/Users/daiyanze/Documents/work/bd-wt-327/acceptance/wire-site/wire-site.behaviour.ts:618:25)
(fail) the full run sees the front page > fullRunProblem names a run whose site serves the placeholder [1171.63ms]
 0 pass
 11 filtered out
 1 fail
 2 expect() calls
Ran 1 test across 1 file. [1343.00ms]
FAIL: acceptance behaviour "the full run sees the front page"
```
Now (0):
```
PASS: fullRun over a launcher whose pipeline finishes its run but whose site serves the placeholder gets a fullRunProblem naming the placeholder; scripts/local-full-run.test.ts passes with a placeholder test
```

### 7-wrangler-binds-db.sh: pass

Before, at the lock (1):
```
FAIL: apps/web/wrangler.jsonc binds DB 0 times: null
```
Now (0):
```
PASS: apps/web/wrangler.jsonc binds DB at the top level to bd-pipeline's database (bd-content) and its previews block binds nothing; scripts/wrangler-previews.test.ts passes
```

### 10-verify-local-not-found.sh: pass

Before, at the lock (1):
```
FAIL: get /topic/nope is not an HTML page: 404 application/octet-stream
```
Now (0):
```
PASS: verify-local up (no --fixtures): after the first run get / is 200, prints no page, and its saved page has 0 '2.0 scaffold'; get /topic/nope is 404 text/html, prints no page, and its saved page is the not-found page: the masthead ("Breaker Delta" linking home), one picture named "A red and white lifebuoy floating on the sea", links to / and /search
```

### 11-route-error-page.sh: pass

Before, at the lock (1):
```
FAIL: handle rejected with the planted TypeError; #138 wants the page that did not load
```
Now (0):
```
PASS: a route's TypeError over a readable database: handle answers 503, text/html, no-store, the masthead ("Breaker Delta" linking home), one paragraph and one "Try again" link to /?from=the-check; no "[site] cannot read the database:" line
```
