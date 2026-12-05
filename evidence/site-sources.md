# Evidence: site-sources

**pass** · 7 of 7 checks pass · head 892f3b6b · plan 44ba07a · lock a201798c5b9d
2026-12-05T05:35:02.970Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not covered: Every datum the site's query layer needs has an owner and the site reads the content database
- not covered: The decision and its contracts are in ADR 0021; the plan is `docs/plans/site-facts.yaml` (`site-sources`).
- not verified: `apps/web/src/queries` reads source facts from `source_groups`, `source_facts`, `source_texts` and `source_members` through `ctx.sources()`, one SELECT (probe P16) read once per request like `settings()` and `board()`. (check 4 sees at most one statement per table per request, not that it is one SELECT over all four or that it goes through `ctx.sources()`)
- not covered: `siteMeta` takes mail and analytics from one constant that names #157 and #155. (check 7 sees both off; nothing reads the constant or its comment)
- not verified: `writerOutsideSettings` is an input. (the behaviour test passes it as the ADR's `QueryDeps` field; nothing typechecks the declared shape)
- not covered: The written world in `apps/web/test/world.ts` stores its sources as rows.
- not covered: It depends on `sources-step` because the seeded contract test asks for sources by id (probe P18).
- not covered: The comment on `QueryContext.board` states the exception of section 4, names inside finished and past editions included.
- not covered: Cloudflare's free plan allows 50 queries per request and a page has up to 53 today; the owner is on Workers Paid, with 1000 (2026-12-01).
- not covered: Not here: wiring (`wire-site`), the sources page (#136).
- not verified: A check in `apps/web/test/checks.ts`, so on bun:sqlite and, through `scripts/cloudflare-smoke.ts`, on D1. (check 3 runs every check of `checks.ts` on bun:sqlite and on D1 through its own Miniflare, and proves the rules with its own test on both; it cannot tell which of the writer's checks covers them, and does not run `cloudflare-smoke.ts`, which needs a built Worker)
- not verified: the writer's tests named by criteria 2, 4, 5, 6 and 7 pass, but a check cannot see that each covers every clause; each clause is proved instead by `site-sources.behaviour.ts`, written from ADR 0021 section 4.
- not covered: Depends on #325, #322.

## Request

> # [site-sources] The site reads its sources from the database
> 
> ## Why
> 
> Every datum the site's query layer needs has an owner and the site reads the content database
> 
> The decision and its contracts are in [ADR 0021](https://github.com/daiyanze/breaker-delta/blob/develop/docs/adr/0021-site-facts-in-the-database.md); the plan is `docs/plans/site-facts.yaml` (`site-sources`).
> 
> ## What
> 
> ADR 0021, section 4. `apps/web/src/queries` reads source facts from
> `source_groups`, `source_facts`, `source_texts` and `source_members`
> through `ctx.sources()`, one SELECT (probe P16) read once per request
> like `settings()` and `board()`; `SiteFacts` is deleted. `siteMeta` takes mail and analytics from one
> constant that names #157 and #155; `writerOutsideSettings` is an input.
> The written world in `apps/web/test/world.ts` stores its sources as
> rows. It depends on `sources-step` because the seeded contract test
> asks for sources by id (probe P18). The comment on
> `QueryContext.board` states the exception of section 4, names inside
> finished and past editions included.
> 
> Cloudflare's free plan allows 50 queries per request and a page has up
> to 53 today; the owner is on Workers Paid, with 1000 (2026-12-01).
> 
> Not here: wiring (`wire-site`), the sources page (#136).
> 
> ## Acceptance criteria
> 
> - [ ] `git grep -n 'SiteFacts' -- apps/web` prints nothing.
> - [ ] `bun test apps/web/test/queries.test.ts -t "left the source list"` passes: a group with `delisted_at` is in neither `sources()` nor search nor the `reporting` count; `source(id)` answers for it with state `off` and passes the contract; its echoes keep its name; a group switched off at the desk and still listed is in `sources()` as `off`.
> - [ ] A check in `apps/web/test/checks.ts`, so on bun:sqlite and, through `scripts/cloudflare-smoke.ts`, on D1: a `source_groups` row with no `source_facts` row, and a row of layer 3, are no source; with the tables empty `sources()` is empty and passes the contract; a group's description in none of the settings' languages is still given, and `members` equals the number of `memberNames`.
> - [ ] `bun test apps/web/test/queries.test.ts -t "the sources once"` passes: the existing once-per-request test, extended and renamed. Over one context, `siteMeta`, `edition`, `changes`, `echoes`, `sources`, `source` and `search` at once, then a topic, send at most 1 statement naming each of `source_groups`, `source_facts`, `source_texts` and `source_members` (today `source_groups`: 4 on `/`, 3 on a topic).
> - [ ] `bun test apps/web/test/queries.test.ts -t "an unfinished run"` passes: after `syncSources` adds a group, drops one and renames one that has an echo in the last and in an earlier edition's classifieds, with that run still `running` and, in a second case, `failed`, `sources()` has the added group as `not_scanned`, the new name and not the dropped group; `lastSlot` and every other group's counts and state are those of the last finished run; `edition()` and the earlier edition are what they were except `groupName`, which is the new name (and so in `echoes()` and the topic's clippings); the dropped group's echoes keep its name.
> - [ ] `bun test apps/web/test/queries.test.ts -t "a database the pipeline wrote"` passes with the 20 ids of `LAUNCH_GROUPS` as `groupIds` in place of `SITE.sources`, so every `source(id)` is checked on rows the step wrote, and a new test in that block, `the list as the step wrote it`, finds the 20 names, categories, roles, descriptions and member names of the list in `sources()` and `source(id)` (`-t "the list as the step wrote it"` matches no test today).
> - [ ] `bun test apps/web/test/queries.test.ts -t "mail and analytics"` passes: `siteMeta` reports every one of them off, and `summariesEnabled` follows `writerOutsideSettings` and `summarizeProviders`.
> 
> ## Depends on
> 
> - #325
> - #322
> 
> ---
> _Generated by [Claude Code](https://claude.com/claude-code)_

## Project tests: pass

`bun test`

## Passed

### 1-no-site-facts.sh: pass

Before, at the lock (1):
```
apps/web/src/queries/context.ts:29:export interface SiteFacts {
apps/web/src/queries/context.ts:48:  site: SiteFacts;
apps/web/src/queries/context.ts:104:export function queryContext(deps: { db: Database; clock: Clock; site: SiteFacts }): QueryContext {
apps/web/src/queries/index.ts:13:import { queryContext, type SiteFacts } from "./context.ts";
apps/web/src/queries/index.ts:21:export type { SiteFacts, SourceFacts } from "./context.ts";
apps/web/src/queries/index.ts:26:  site: SiteFacts;
apps/web/src/queries/sources.ts:3: * (`SiteFacts`), and everything measured from the echoes and the scans. A
apps/web/test/checks.ts:34:import { createDatabaseReadQueries, type SiteFacts } from "../src/queries/index.ts";
apps/web/test/checks.ts:59:  const layer = (db: Database, now = NOW, site: SiteFacts = SITE): ReadQueries =>
apps/web/test/checks.ts:70:  const read = async (now?: number, site?: SiteFacts) => layer(await world(), now, site);
apps/web/test/world.ts:31:import type { SiteFacts } from "../src/queries/index.ts";
apps/web/test/world.ts:51:export const SITE: SiteFacts = {
FAIL: git grep -n 'SiteFacts' -- apps/web prints 12 lines
```
Now (0):
```
PASS: git grep -n 'SiteFacts' -- apps/web prints nothing
```

### 2-left-the-source-list.sh: pass

Before, at the lock (1):
```
bun test v1.4.2 (50a8a8387)

error: regex "left the source list" matched 0 tests. Searched 1 file (skipping 175 tests) [106.00ms]
FAIL: bun test apps/web/test/queries.test.ts -t "left the source list"
```
Now (0):
```
PASS: queries.test.ts -t "left the source list" passes; on the pipeline's rows, after syncSources drops devto and the desk switches arxiv off: devto is in neither sources() (19 groups) nor search, reporting is 18, source(devto) is off and passes SourceDetailSchema, its echoes are still 'DEV.to top posts', arxiv is listed as off
```

### 3-what-is-a-source.sh: pass

Before, at the lock (1):
```
at async <anonymous> (/Users/daiyanze/Documents/work/breaker-delta/.claude/worktrees/agent-acaec10bca175332f/acceptance/site-sources/site-sources.behaviour.ts:233:11)
(fail) what is a source > on bun:sqlite: no facts or layer 3 is no source; empty tables, any-language description, members [3.58ms]
125 |     status: status(s.id),
126 |   }));
127 | }
128 | 
129 | export async function sources(ctx: QueryContext): Promise<SourceList> {
130 |   const list = await groups(ctx, ctx.site.sources);
                                           ^
TypeError: undefined is not an object (evaluating 'ctx.site.sources')
      at sources (/Users/daiyanze/Documents/work/breaker-delta/.claude/worktrees/agent-acaec10bca175332f/apps/web/src/queries/sources.ts:130:38)
      at sourceRules (/Users/daiyanze/Documents/work/breaker-delta/.claude/worktrees/agent-acaec10bca175332f/acceptance/site-sources/site-sources.behaviour.ts:137:38)
      at async <anonymous> (/Users/daiyanze/Documents/work/breaker-delta/.claude/worktrees/agent-acaec10bca175332f/acceptance/site-sources/site-sources.behaviour.ts:238:11)
(fail) what is a source > on D1: no facts or layer 3 is no source; empty tables, any-language description, members [328.86ms]
 1 pass
 7 filtered out
 2 fail
 1 expect() calls
Ran 3 tests across 1 file. [67.42s]
FAIL: acceptance behaviour "what is a source"
```
Now (0):
```
PASS: the checks of apps/web/test/checks.ts pass on bun:sqlite and on D1 (Miniflare); on both, a row with no facts and a layer-3 row are no source (source(id) null), empty tables give an empty sources() that passes SourceListSchema, a ja-only description is given under languages [en], and members equals memberNames (3 and 1)
```

### 4-the-sources-once.sh: pass

Before, at the lock (1):
```
bun test v1.4.2 (50a8a8387)

error: regex "the sources once" matched 0 tests. Searched 1 file (skipping 175 tests) [103.00ms]
FAIL: bun test apps/web/test/queries.test.ts -t "the sources once"
```
Now (0):
```
PASS: queries.test.ts -t "the sources once" passes; on the pipeline's rows one context's siteMeta, edition, changes, echoes, sources, source, search and then a topic send at most 1 statement naming each of source_groups, source_facts, source_texts and source_members
```

### 5-an-unfinished-run.sh: pass

Before, at the lock (1):
```
bun test v1.4.2 (50a8a8387)

error: regex "an unfinished run" matched 0 tests. Searched 1 file (skipping 175 tests) [89.00ms]
FAIL: bun test apps/web/test/queries.test.ts -t "an unfinished run"
```
Now (0):
```
PASS: queries.test.ts -t "an unfinished run" passes; with a running and with a failed run that synced the list and scanned: the added group is not_scanned, hackernews has its new name, lobsters is gone, lastSlot and all other counts and states are unchanged, edition(), the 0500 edition, echoes() and every topic are as before but for hackernews' groupName, lobsters' echoes keep 'Lobsters hottest'
```

### 6-a-database-the-pipeline-wrote.sh: pass

Before, at the lock (1):
```
FAIL: apps/web/test/queries.test.ts does not use LAUNCH_GROUPS
```
Now (0):
```
PASS: queries.test.ts -t "a database the pipeline wrote" (with "the list as the step wrote it") passes and probes LAUNCH_GROUPS; on the seeded rows every contract check passes with the 20 LAUNCH_GROUPS ids, and sources() and source(id) give each listed group's name, category, role, en/zh/ja description and member names
```

### 7-mail-and-analytics.sh: pass

Before, at the lock (1):
```
bun test v1.4.2 (50a8a8387)

error: regex "mail and analytics" matched 0 tests. Searched 1 file (skipping 175 tests) [77.00ms]
FAIL: bun test apps/web/test/queries.test.ts -t "mail and analytics"
```
Now (0):
```
PASS: queries.test.ts -t "mail and analytics" passes; siteMeta has mail and all three analytics off, and summariesEnabled is false only with writerOutsideSettings false and no summarizeProviders (false, true, true, true)
```
