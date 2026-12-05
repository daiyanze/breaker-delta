# 0021 The site's facts live in the content database

Date: 2026-12-01. Status: accepted (the owner merged it, #318, 2026-12-01).
Builds on 0008, 0015, 0017 and 0018. Names every owner of what
`SiteFacts` (#57, `apps/web/src/queries/context.ts`) lists.

## Goal

The owner agreed a table of owners ("按照你的建议来", 2026-12-01) and the
scope ("好的", the same day): every datum the query layer needs has an owner,
none is hard-coded, and the site reads the database.

Done means, as a check: after `bun run local` with `BD_SOURCES=fixtures` has
run one scan, `/` and the sources data come from the database and pass the
#162 contract checks on it, and changing one display-limit setting changes
the page (`scripts/local-site.test.ts`, issue `wire-site`).

Out of scope: an editor for the source list (later work of #76, first-run
setup #153), the settings page (#75, #140), analytics (#155), mail (#157),
the `editionDays` setting (a separate change; owner, 2026-12-01), and preview
bindings (#248, which depends on `wire-site`).

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| Source descriptions per language, category, role, members and member names are stored in the database, written by a pipeline step from its source list | owner, 2026-12-01 |
| Those facts are columns on `source_groups` | owner, 2026-12-01 (the agreed table). **This record differs:** it puts them in three tables beside `source_groups`, for P10 and P11. The session that briefed this plan allowed child tables; the owner has not been asked. Awaiting the owner (question 1) |
| Migrations only add | `AGENTS.md` |
| `tier` is the role | owner, 2026-12-01 |
| The site name and the seven display limits are settings | owner, 2026-12-01 |
| `overdueGraceDays` is 3 | board 07 ("3 days after its due date"); as the setting's default, the agent's proposal, awaiting the owner |
| `recentScans` is 48 | board 22 ("The last 48 hourly scans"); as the setting's default, the agent's proposal, awaiting the owner |
| `siteName` is "Breaker Delta" | inherited: the fixtures' site name |
| `classifiedsShown` 11, `trendRuns` 8, `relatedWaves` 3 | agent's proposal: the largest the `busy` fixtures show, awaiting the owner |
| `failingAfterMissed` 3 | agent's proposal: the fixtures call 1 missed late and 4 failing, so 2, 3 and 4 all fit; awaiting the owner |
| `stubDays` 8 | agent's proposal: the fixtures' 11:00 edition of Nov 19 shows a test due Nov 26 18:00, more than 7 times 24 hours later; awaiting the owner |
| The setting names, and every minimum and maximum | agent's proposal |
| The role is read from `layer`, with no column of its own | agent's proposal, awaiting the owner |
| A group out of the list keeps its page, as `off` | agent's proposal, awaiting the owner |
| `mastodon` is a `forum`; a number in a description is the group's member count (so two fixture counts change) | agent's proposal, awaiting the owner |
| A page knows it shows fixtures from a flag set where the fixture layer is chosen; no contract change | the challenge session asked for it; the form is the agent's proposal |
| When production first gets `wire-site` | the owner's (question 4) |
| A failed sources step fails the run | agent's proposal; it changes what can stop a run, so it is the owner's (question 2) |
| The account is on Workers Paid | owner, 2026-12-01 |
| The mail flag comes from #157's delivery configuration, the analytics switches from #155's settings; both off until those exist | owner, 2026-12-01 |
| Whether a writer outside settings exists is passed at start | owner, 2026-12-01 |
| The last issue wires the site; `READ_SOURCE=fixtures` stays | owner, 2026-12-01 |
| The desk, not the source list, owns `source_groups.enabled` and `.min_interval_minutes` | agent's proposal, awaiting the owner (question 3). #76 says only "Enable or disable each fetch group and set its minimum interval", and that the switches live in the Settings tab and first-run setup |
| The `editionDays` setting is a change of its own | owner, 2026-12-01 |
| The sync never writes `enabled` and `minIntervalMinutes` of an existing row | agent's proposal (the session that briefed this plan), awaiting the owner; it follows from the row above |
| A group out of the list keeps its history and its name, and stops being listed without `enabled` | agent's proposal (the session that briefed this plan), awaiting the owner; how is the agent's too (below) |
| Eight groups' categories, and seven groups' descriptions | the fixtures (#162); the counts in two of the seven are wrong for the list (P6) |
| Member names of `official_blogs` (17) and `hackernews` (2) | the fixtures. They name members of a third group, `google_news`, which are not used (P6) |
| The other twelve groups' descriptions and categories, `google_news`'s description, all in three languages, and every other member name | to be drafted by the agent in `source-list`, marked as drafts, for the owner to review |
| Everything else below | agent's proposal |

## Constraints

| # | Constraint | Source |
| --- | --- | --- |
| C1 | Only `apps/pipeline` writes the content database | invariant 7 |
| C2 | No Cloudflare tooling or API on the local path | invariant 8, ADR 0018 |
| C3 | Behaviour comes from settings with defaults in `@bd/contracts` | invariant 9, ADR 0008 |
| C4 | `apps/web` may not import the pipeline, by name or by path | `scripts/check-deps.ts` |
| C5 | Pages (`apps/web/src/core`) read through the read contracts only | ADR 0017, `check-deps` |
| C6 | An app core uses the ports and standard Web APIs | ADR 0018 |
| C7 | Migrations only add; no foreign keys; an enum column has a named CHECK | `AGENTS.md`, `docs/schema.md`, L19 |
| C8 | `enabled` and `minIntervalMinutes` belong to the desk | agent's proposal, awaiting the owner; #76 gives the desk the switches and does not say who owns the columns |
| C9 | A statement binds at most 100 values on D1 | `apps/web/src/queries/context.ts` (`among`), `scan.ts` |
| C10 | A step's output holds ids and counts | invariant 6, `runner.ts` |
| C11 | Every query layer passes the #162 checks on bun:sqlite and D1 | #57, ADR 0017 |
| C12 | Locally the site starts before the pipeline, which purges it in its first run | `apps/local/start.ts` |
| C13 | Merging deploys nothing; the production deploy applies migrations, then deploys the pipeline, then the site, after the owner approves | `AGENTS.md`, `.github/workflows/deploy.yml` |

No recorded decision is contradicted. ADR 0017 says `READ_SOURCE` picks the
query layer; it still does.

## Probes

Run on 2026-12-01 on `origin/develop` at 5b05b60, Bun 1.4.2, macOS arm64,
SQLite 3.51.0. Fixture sources and the fake model only (invariant 6).

| # | Probe | Result |
| --- | --- | --- |
| P1 | A read-only bun:sqlite connection next to a WAL writer | reads committed rows during an open write; sees a commit and a column added after it opened; `DELETE` and `DELETE ... RETURNING` throw `SQLITE_READONLY`; still reads after the writer closed |
| P2 | Read-only open with no file | throws `SQLITE_CANTOPEN` and makes no file |
| P3 | Read-only open of a WAL file that has no `-wal` and `-shm` | throws `SQLITE_CANTOPEN` at the first query (Apple's SQLite); works once a writer has the file open, even one that wrote nothing |
| P4 | Keys a D1 binding takes in wrangler 4.164.0's `config-schema.json`, in the top level, an environment and `previews` | `binding database_name database_id jurisdiction preview_database_id migrations_table migrations_dir migrations_pattern database_internal_env remote`; "read only" is nowhere in the schema, in any spelling. `D1Database` in `workers-types` has `prepare`, `batch`, `exec`, `withSession`, `dump`: no read-only form |
| P5 | The query layer behind the site core, on the pipeline's own rows (three fixture runs) | `/` is 200; on an empty migrated database it is the fresh page; with no tables it throws `no such table: settings` |
| P6 | The source list against the fixtures | 20 groups, 8 in the fixtures, no role differs; `bluesky` is "40 accounts" there and 7 feeds in the list, `tech_media` "15 outlets" and 16; `google_news` is "Topic feeds" with the members "Technology" and "Artificial intelligence" (and `members` 1), while its adapter reads one search for `AI` (`adapters/feeds.ts`) and the list gives it no members |
| P7 | `source_groups` after three runs | 0 rows |
| P8 | A site that opens the file read-only on request, started before the pipeline | before it: the placeholder, and no file made; just after: the fresh page; 517 pages, every answer 200, while the run wrote and just after; then 2 topic links for 2 waves up; a setting changed on another connection is read; a write through the site's handle throws `SQLITE_READONLY` |
| P9 | `classifieds` 2, then 11, on the same rows | the front page has 3 boxes, then 12 (the site's own ad is one) |
| P10 | `ADD COLUMN ... CONSTRAINT c CHECK (...)` on `source_groups` | SQLite takes it, but `schema.test.ts` fails: its CHECK reader expects one constraint per line of a CREATE statement. `ADD COLUMN ... NOT NULL` with no default is refused |
| P11 | New tables with the same CHECK | `schema.test.ts` passes (45 tests) |
| P12 | On sketch A, imports that must not be possible | `check-deps` reports `@bd/db/d1` in the local adapter, `@bd/db/bun` in the Worker and in the core, `@bd/db/d1` in the queries, `bun:sqlite` in the D1 adapter. `bun:sqlite` directly under `packages/db/src` passes `check-deps` (the rule covers `bun/` too) and fails `tsc` (TS2307). `node:fs` in `bun/`, which needs it to look for the file, is refused by the rules as sketched; with `node:` allowed in the parent and the `bun` rule it passes there, `check-deps` still reports it in `d1/`, and directly under `packages/db/src` `tsc` refuses it (TS2591) |
| P13 | Importing `@bd/db/d1` in a program with Bun's types | does not compile (`D1Database` is unknown) |
| P14 | The eight settings added to `SettingsSchema` | the three `desk-settings.json` fixtures fail until they list them |
| P15 | Statements per page through the query layer | on the pipeline's rows `/` 40, `/record` 25, each of 2 topics 49; on the written world of `apps/web/test/world.ts` `/` 35, 11 topics from 5 to 53, one over 50. Cloudflare's limits page (read the same day) says 50 queries per invocation on the free plan and 1000 on the paid one, a `batch()` counting as one; it names no read-only binding. A pipeline run over the fixtures makes 139 port calls, the next 54 |
| P16 | One SELECT over the four tables (LEFT JOIN, `json_group_array` per group), through the `readOnly` guard, on bun:sqlite and on D1 (Miniflare) | the same rows on both; members in `position` order; a group with no facts has its name and nulls |
| P17 | Statements naming `source_groups` per request, today | `/` 4, a topic 3, `sources` with `echoes` and `search` 5 |
| P18 | `source(id)` on rows the pipeline wrote, with no facts stored | null, which `SourceDetailSchema` refuses: the seeded contract test needs the step |
| P19 | A read-only handle in another process beside the running launcher | reads the finished run; `DELETE` -> `SQLITE_READONLY` (macOS; Linux and Windows: the record `db-adapters` adds to `spike-local.ts`) |
| P20 | A run 250 and 450 ms before midnight in the site's zone, the clock moving 100 ms a look | `done`, and the edition has 0 classifieds (11 at midday). With `timeZone` America/Los_Angeles: 11. In no quarter hour of a year are Asia/Tokyo and America/Los_Angeles both outside 03:00 to 20:59 |
| P21 | The front page over the database today, seeded and empty, in en, zh and ja | all six hold the fixture note ("Fixture data.", "示例数据。", "サンプルデータです。"): `fixtureNote` in `front.tsx` is unconditional. All six have `noindex` |
| P22 | A group with a classified echo renamed | its `groupName` changes in all three stored editions, the past ones too; the rest of the last `edition()` is byte for byte the same |
| P23 | Links of `/`, a topic and `/record` over the database that answer 404 | `/about /changes /echoes /search /sources` and the topic's `/api/v1/topics/<slug>` |
| P24 | A database with no tables behind `Bun.serve` | 500 with a 51,698-character developer page that holds the SQL; with `development: false`, `Something went wrong!` |
| P25 | 200,000 reads through `sqliteDatabase` on one read-only handle | resident memory 95 MB after 50,000, 97 after 200,000; a `TRUNCATE` checkpoint is not blocked by the idle reader, nor after 100 `first()` of many rows; `close(true)` is accepted (macOS). Handles after `close` are P27: the first version of this row, "after both connections closed no handle is open", was wrong, since its script had collected garbage first |
| P26 | No `bun install`, as in `spike-local.yml`'s `downloaded` job | `../packages/db/src/bun/index.ts` loads; `@bd/db/bun` does not (`Cannot find module`). Here neither does `steps.ts`, which the job's script imports and which passes in CI; why was not found |
| P27 | Files of the folder the process has open, after one read through `sqliteDatabase` on a read-only handle, each in a fresh process, with no garbage collection (macOS, `lsof`) | `close()` 4, and 0 only after a collection; `close(true)` 0; a finalised statement then `close()` 0 |
| P28 | A `content.db` that cannot be opened | a directory of that name, or a file nobody may read: the constructor throws `SQLITE_CANTOPEN`; a file that is not a database: the first query throws `SQLITE_NOTADB`. Opened outside `handle`, with `READ_SOURCE=fixtures`: `/` and `/health` are both 500 with Bun's developer page of about 51,200 characters |
| P29 | Where an error's class and code are | no tables: `DrizzleQueryError` without a code, `cause` `SQLiteError` `SQLITE_ERROR`; refused settings: `ZodError`, no code, no cause; settings not JSON: `SyntaxError`, the same; a D1 call that rejects: `DrizzleQueryError`, `cause` `Error`, no code |
| P30 | Sketch A's `handle` with the opener (its `handle` is real code; the opener stands in for `readOnlyContent`) | no tables, refused settings, not a database, a directory: `/` 500, `text/plain`, `no-store`, `/health` 200, one log line each: `SQLiteError SQLITE_ERROR`, `ZodError no code`, `SQLiteError SQLITE_NOTADB`, `SQLiteError SQLITE_CANTOPEN`; a D1 that rejects: `Error no code`; the directory with fixtures: `/` and `/health` 200. It looked at `/` and `/health` only: `/nope`, `/favicon.ico` and `/robots.txt` were 500 too (PR review), see P31 |
| P31 | Sketch A after the PR review: a path with no language and no route answered before the layer is asked for | over a directory named `content.db`: `/`, `/zh/`, `/topic/x`, `/record`, `/zh/nope` and `/en/nope` 500, `/health` 200, `/nope`, `/favicon.ico` and `/robots.txt` 404 with the opener not called; the same 404s with no file and on a migrated database, where `/zh/nope` is 404 and `/en/nope` 302, as today. `bun test apps/web/src`: no snapshot changes; the one failure is the test that makes its own fixture site (`pages.test.ts`). Amended 2026-12-05 (owner, "#327选方案1"): #67 merged after this probe and made `/robots.txt`, `/sitemap.xml`, `/llms.txt` and `/feed.xml` files of the site built from `siteMeta()`, so they are not paths with no route: they read the database, and over one that cannot be read they are a 500 like the pages. `/robots.txt` leaves the list of 404s; `/nope` and `/favicon.ico` stay |
| P32 | A page's own bug, with failures of the reads told apart from it | over a readable database `TypeError: page bug` is thrown on, with no log line; before, it was logged as a database that cannot be read. Amended 2026-12-05 (owner, option 1 on #380): since #138 it is the page that did not load (503), still with no such log line |
| P33 | An `open()` that runs `PRAGMA schema_version` before it keeps the handle | a file that is not a database: 500, 500, and 200 once it is replaced, with no restart; a file with no tables: 500, and 200 on the same handle once its tables are made; a readable file replaced under a kept handle: `SQLITE_IOERR_VNODE` (macOS) until a restart |

## Use

1. An entry of the source list: one place, every language, a name beside
   each feed.

```ts
{
  id: "hackernews",
  name: "Hacker News front page and Show HN",
  tier: "first_hand",
  category: "forum",
  description: { en: "Front page and Show HN, counted as one", zh: "…", ja: "…" },
  countsAsOne: true,
  minIntervalMinutes: 0,
  probeUrl: "…",
  members: [{ name: "Front page", url: "…" }, { name: "Show HN", url: "…" }],
}
```

2. A run writes it. What the desk switched off stays off, and a group taken
   out of the list keeps its row and its name.

```ts
await sourcesStep({ groups: LAUNCH_GROUPS }).run(ctx);
await db.update(sourceGroups).set({ enabled: false }).where(eq(sourceGroups.id, "devto"));
await sourcesStep({ groups: LAUNCH_GROUPS.filter((g) => g.id !== "lobsters") }).run(ctx);
// devto: still off. lobsters: its name, and `delisted_at`.
```

3. The site takes a database, a clock and one flag. No facts.

```ts
const content = readOnlyContent(dataDir); // @bd/db/bun
handle(request, vars, { db: () => content.open(), clock }); // gives null: the placeholder; throws: a 500
createDatabaseReadQueries({ db, clock, writerOutsideSettings: false });
```

## Shapes considered

Both were sketched as code, with the examples, on a commit of shared parts
(settings, adapters, wiring): `sketch/site-facts-a` and `sketch/site-facts-b`,
local only. Each passes `bun run typecheck` and `bun run check:deps`.

- **A. The database owns the facts.** A step, the first of a run, writes the
  source list into tables; the site reads them.
- **B. A static package.** `@bd/sources` holds the list; the pipeline and the
  site import it; no table, no step.

| | A | B |
| --- | --- | --- |
| One owner | The list in `apps/pipeline`; the tables by `syncSources`. `source_groups` has two owners, by column | The list in the package. But the fact "the list the last run scanned" has no owner: each app has the list of its own build |
| What a caller must know | `createDatabaseReadQueries({ db, clock, writerOutsideSettings })` | The same; and whoever removes a group must move it to a retired list |
| Failure and proof | Empty until the first run; then proved by rows (`sql`), by the query checks and on both runtimes | Never empty. A pipeline and a site of two builds disagree, and no check sees it. Deleting an entry type-checks and its echoes turn into an id |
| Invariants | 7: one more table set, one writer. 3: unchanged, `fetch group` stays the unit | 7: nothing to write. 9: no change |
| One-way doors | Three tables and a CHECK | A package both apps build from; an editor (#76, #153) then needs A's tables anyway, with this package as a second source to take out |
| A newcomer's guess | A change to a group is made in the list; `schema.ts` says who writes each table | A change is made in the list; `source_groups` next to it still has `name` and `layer` that nothing fills |

B is smaller (no migration, no step) and loses on a rule this plan proposes
and on the owner's choice of the database: a group taken out of the list
must keep its name, which B leaves to a person's memory. It also fights the code: `echoes.ts` must import
`sources.ts`, which imports it. The sketches give no evidence against the
owner's choice of database columns, so A stands.

Smaller variants of A, not shapes of their own:

- Columns on `source_groups`. A nullable `category` and a CHECK the schema
  test cannot read (P10). New tables take NOT NULL, pass the test as it is,
  and leave the desk's table to the desk.
- One JSON column. `docs/schema.md` keeps JSON for ids, numbers and codes,
  and a description could not be read by language.
- A `role` column. `layer` already stores it: 1 is discovery and 2 is spread
  (`schema.ts`), the read contract's `first_hand` ("where stories start") and
  `relaying` ("where they spread"). A second column could disagree with it.
- A `members` count column. It is the number of member rows.
- Syncing at the start of a tick. A step is recorded in `run_steps`, is
  retried, and is what the owner asked for.

## Decision

### 1. The source list

`apps/pipeline/src/sources/launch-groups.ts` stays the one list.

```ts
export interface SourceMember { name: string; url: string }
export interface LaunchGroup { /* as today, but */ members?: readonly SourceMember[] }
/** What a scan needs, and the facts the site shows. */
export interface ListedGroup extends LaunchGroup {
  category: SourceCategory;                        // @bd/contracts, named in this plan
  description: Readonly<Record<Language, string>>; // a missing language does not compile
}
export const LAUNCH_GROUPS: readonly ListedGroup[];
```

A name sits beside its URL, so the two cannot drift. A group with no
`members` has one member, itself (its name). A number in a description is
the group's member count; a test holds it, because the fixtures' two wrong
counts (P6) would otherwise be copied.

### 2. Tables

Migration `0005_source_facts.sql` (or the next free number), add-only.

```ts
/** Written by `syncSources` only. */
export const sourceFacts = sqliteTable("source_facts", {
  groupId: text("group_id").primaryKey(),
  category: text("category", { enum: values(SourceCategorySchema.options) }).notNull(),
  /** When a run found the group gone from the source list; null while it is listed. */
  delistedAt: integer("delisted_at"),
}, () => [check("source_facts_category", oneOf("category", SourceCategorySchema.options))]);
export const sourceTexts = sqliteTable("source_texts", {
  groupId: text("group_id").notNull(),
  lang: text("lang").notNull(),
  description: text("description").notNull(),
}, (t) => [primaryKey({ columns: [t.groupId, t.lang] })]);
export const sourceMembers = sqliteTable("source_members", {
  groupId: text("group_id").notNull(),
  position: integer("position").notNull(),
  name: text("name").notNull(),
}, (t) => [primaryKey({ columns: [t.groupId, t.position] })]);
```

`source_groups` does not change. `lang` has no CHECK, as in `summary_texts`,
so a new language needs no migration.

| State | Written by |
| --- | --- |
| the source list | `launch-groups.ts` |
| `source_facts`, `source_texts`, `source_members`; `source_groups.name`, `.layer`; which rows `source_groups` has | `syncSources`, called by the sources step; first-run setup (#153) may call it before the first run, since its switches update rows that must exist |
| `source_groups.enabled`, `.min_interval_minutes` | the desk (#76, #153), by UPDATE; `syncSources` sets them on the row it inserts, `enabled` true and the list's interval, and never after |
| settings | `apps/pipeline/src/core/settings.ts` |

### 3. The sources step

```ts
// apps/pipeline/src/core/sources.ts
export interface SourcesOutput { listed: number; written: string[]; delisted: string[] }
/** The one writer. Needs no run: the step calls it, and #153 may before the first run. */
export function syncSources(db: Db, groups: readonly ListedGroup[], nowMs: number): Promise<SourcesOutput>;
/** Named "sources"; `syncSources` with the run's clock, and nothing else. */
export function sourcesStep(deps: { groups: readonly ListedGroup[] }): Step;
```

- First of the run: `STEP_NAMES` gains `"sources"` before `"scan"`, 13 steps.
- It reads the rows, compares them with the list, and writes the difference
  in one batch; with no difference it writes nothing. Lists go in as one JSON
  parameter (`json_each`), so no statement binds many values (C9).
- `layer` is 1 for `first_hand`, 2 for `relaying`.
- A group in `source_facts` that the list does not hold gets `delisted_at`,
  once; back in the list, it is null again. Nothing is deleted except member
  and text rows of a listed group that the list no longer has.
- It writes no row of layer 3 and touches none.
- `syncSources` is safe to call before any run, twice, and twice at once (a
  first run's step beside #153): its batch upserts, so both end with the
  list. This plan adds no caller but the step; the pipeline is the only
  writer either way.
- **Failure.** It fails as every step does: retried `stepMaxAttempts` times,
  then the run is `failed` and nothing after it runs, scan included. Two
  things can fail it. The database refuses a write, and then ingest's would
  fail too. Or the list holds what a CHECK refuses, which would stop every
  run until a fix: `sources.test.ts` writes the real list into a database the
  real migrations made, so `bun run check` catches it. Catching the error
  instead would keep echoes coming with old labels, but hides a database
  error in a `done` step, against L6 and L24; and from #76 on, scan reads
  what it writes. Last in the run is no better: a run that fails there is no
  board either. This is question 2 for the owner.

### 4. The query layer

`SiteFacts` is deleted.

```ts
export interface QueryDeps { db: Database; clock: Clock; writerOutsideSettings: boolean }
export type SourceFacts = Pick<SourceGroup, "id" | "name" | "description" | "role" | "category" | "members">
  & { memberNames: readonly string[]; listed: boolean; enabled: boolean };
/** A row of `source_groups`. Its facts are null for layer 3 and until `syncSources` has written it. */
export interface SourceRow { id: string; name: string; facts: SourceFacts | null }
export interface QueryContext { /* as today, without `site` */ writerOutsideSettings: boolean; sources(): Promise<readonly SourceRow[]> }
```

- `ctx.sources()` is read once per request and kept, like `settings()` and
  `board()`, with one SELECT over the four tables (P16). One statement sees
  one state, so no request mixes two lists while a run commits a new one, and
  no request reads any of the four twice (today `/` reads `source_groups`
  four times, P17).
- **An exception to the board.** `QueryContext.board` says no row of a run
  that has not finished shows. Source facts have no slot: what a run wrote
  in its first step shows at once, though the run is still going or failed
  later. They are the list, not a measurement, and settings are read the
  same way. A group new in such a run is `not_scanned` until a finished run
  has scanned it. A name is a name, not the run's: a renamed group's
  `groupName` changes wherever an echo shows it, in the last edition, in past
  ones, in `echoes()` and in clippings, at once (P22). Nothing else in an
  edition changes. `site-sources` says all this in the comment on
  `QueryContext.board`.
- A source is a `source_groups` row of layer 1 or 2 with a `source_facts`
  row. `sources()` and search hold the listed ones, by layer, then id.
  `members` is the number of its member rows.
- A group out of the list is in no list and no count. `source(id)` still
  answers for it, with the state `off` (the contract's word for a group that
  is not read), so a link from an old echo is not dead. Its echoes keep its
  name: `groupNames` reads every row of `ctx.sources()`. Their icon becomes
  the newspaper: the pages take the category from `sources()`, and a group
  the site does not list has that icon (`clippings.tsx`, `classifieds.tsx`).
  That is today's rule for an unlisted source, and no contract changes for it.
- The site name and the limits are read from `ctx.settings()`.
- `siteMeta` reports mail and analytics off from one constant that says why:
  neither feature exists. #157 and #155 replace it with what they store.

### 5. Settings

In `SettingsSchema`, with who decided each value in "Who decided what":

```ts
/** The site's name: page titles and the masthead. */
siteName: z.string().trim().min(1).max(60).default("Breaker Delta"),
/** Heights in a ranking row's `trend`: the last this many finished runs. */
trendRuns: z.number().int().min(1).max(168).default(8),
/** Waves in a topic page's related list. */
relatedWaves: z.number().int().min(0).max(20).default(3),
/** Echoes in an edition's classifieds. */
classifiedsShown: z.number().int().min(1).max(100).default(11),
/** Scans in a source's detail. */
recentScans: z.number().int().min(1).max(500).default(48),
/** Scans missed in a row from which a source is failing; with fewer it is late. */
failingAfterMissed: z.number().int().min(1).max(100).default(3),
/** Days around an edition in which a test coming due, or a verdict confirmed, has a stub. */
stubDays: z.number().int().min(1).max(90).default(8),
/** Days past its due date from which a test with no confirmed verdict is overdue (board 07). */
overdueGraceDays: z.number().int().min(0).max(90).default(3),
```

They apply at the next request, as the query layer reads the settings once
per request. A range can be widened later, not narrowed: a stored value
outside it makes the whole settings row unreadable (`parseStored` in
`apps/pipeline/src/core/settings.ts`, `readSettings` in `context.ts`), which
stops runs and pages alike.

### 6. The adapters' home

`@bd/db/bun` (`sqliteDatabase`, `CONTENT_FILE`, `readOnlyContent`) and
`@bd/db/d1` (`d1Database`): subpath exports, one folder each, one tsconfig
each (`types: ["bun"]`, `types: ["@cloudflare/workers-types"]`), one
`check-deps` rule each. `@bd/db` itself keeps `types: []`.

```ts
export const CONTENT_FILE = "content.db";
export interface ReadOnlyContent {
  /**
   * Opened read-only at the first call that finds the file; null while there
   * is none. Throws when it cannot be opened or its first page cannot be read;
   * it keeps no handle then, and tries again at the next call (P33).
   */
  open(): Database | null;
  /** `close(true)`: no file of the folder stays open, statements or not (P27). */
  close(): void;
}
export function readOnlyContent(dataDir: string): ReadOnlyContent;
```

The `bun` area imports `bun:sqlite` and `node:` (it looks for the file) and
no package at run time, so a script can load it by path with nothing
installed (P26). `check-deps` then lets both through directly under
`packages/db/src`, and `types: []` refuses them there (P12).

The site's local adapter may import `@bd/db/bun` and not `@bd/db/d1`; the
Worker the reverse (P12). The local path gains no Cloudflare code (C2).

### 7. Wiring

```ts
// apps/web/src/select.ts
export interface SiteVars { READ_SOURCE?: string; FIXTURE_SET?: string; MODEL_DRIVER?: string }
/**
 * `db` is called inside `handle`'s try, for every path but `/health` and one
 * with no language and no route; never with `READ_SOURCE=fixtures`.
 */
export interface SiteData { db: () => Database | null; clock: Clock }
export function handle(request: Request, vars: SiteVars, data?: SiteData): Promise<Response>;
// apps/web/src/core/site.ts, routes.ts
export function createSite(queries: QueryLayer, options?: { fixtures?: boolean }): Site;
export interface RouteContext { /* as today */ fixtures: boolean }
```

| `READ_SOURCE` | Database | The site shows |
| --- | --- | --- |
| `fixtures` | any | the fixture set |
| anything else | none | the placeholder |
| anything else | empty, migrated | the fresh page ("The sea is flat.") |
| anything else | with a finished run | that run |

- Locally `startSite({ dataDir })` opens the file on a request, never makes
  it, and keeps the handle. Before the pipeline has made it: the placeholder.
  The launcher starts both in one synchronous stretch and the pipeline
  migrates in it, so no request meets a file without tables; the order of
  the two (C12) does not change.
- Invariant 7 is physical locally (P1). On Cloudflare a binding has no
  read-only form (P4), so `readOnly` in `context.ts` is what enforces it.
- **The fixture note.** `select.ts` passes `fixtures: true` where it makes
  the fixture layer, and nowhere else; the front page shows the note only
  then. The read contract does not say where data comes from, and should
  not: both layers must give the same shapes (ADR 0017). Guessing it from the
  data would be a second rule to keep.
- **A database that cannot be read** (it cannot be opened, has no tables, or
  holds settings the schema refuses) is a 500, not a placeholder: hiding it
  would show an old state as normal. `handle` answers it itself, as plain
  text with `no-store` and no detail, the same on both runtimes; locally
  Bun's own page would show the SQL (P24). It calls `data.db()` in the query
  layer's callback, never with `READ_SOURCE=fixtures`. `createSite` runs the
  callback after `/health`, and after one new line: a path that starts with
  no language and matches no route is 404 at once. Such a path is its own
  page path, so the answer is the one it gets today, with no statement sent.
  What an unreadable database takes down is then every page and every path
  that starts with a language (`/zh/nope` too, since which languages are
  enabled is a setting); `/health`, `/nope`, `/favicon.ico` and all of
  fixtures mode answer as usual (P31). The site's files of #67
  (`/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/feed.xml`) read the
  database like a page (P31, amended 2026-12-05).
  Only what reading throws is answered this way: the opener, and the eleven
  functions of `ReadQueries`, wrapped. A page's own bug is not one of them
  (P32). Amended 2026-12-05 (owner, option 1 on #380, https://github.com/daiyanze/breaker-delta/pull/380#issuecomment-7435177448):
  #138's error pages merged after this was written, and they win over the
  plain-text answers. A page's own bug is #138's page that did not load
  (503, HTML, `no-store`), logged with `console.error`, not thrown on; a
  path with no language and no route gets #138's not-found page, still
  before the layer is asked for; a page's 404 (`/topic/nope`) is the
  not-found page too. `createSite`'s `passes` option lets what reading
  throws through #138's catches, so an unreadable database stays the
  plain 500 below.
  It logs one line, `[site] cannot read the database: <class> <code>`, from
  the error's `cause` when that is an `Error`, else from the error itself
  (P29): the class is its `name`, the code its `code` when that is a string
  of capitals, digits and `_`, else `no code`. No message, SQL or parameter:
  they can hold fetched text. The designed error page is #138.
- `writerOutsideSettings` is `MODEL_DRIVER` set and not empty, the variable
  the pipeline reads; the launcher passes it to both.
- `bd-web` binds `DB` to `bd-content` at the top level only. Its `previews`
  block stays empty until #248; a preview shows the placeholder, as today.
- The site closes its handle in `stop()`, after the pipeline (as the launcher
  stops them today).
- The masthead shows `siteName`, as it already does; what the design calls
  the wordmark, "Breaker Delta", is the setting's default.

## One-way doors

- **The three tables and their names.** Migrations only add.
- **The category CHECK.** A thirteenth category needs a new table or a
  two-release change, as for every enum column here.
- **`layer` as the role.** Once rows mean it, a third role is a new column.
- **`delisted_at` and the kept page.** Links to a group out of the list stay
  valid; taking that back breaks them.
- **The setting names and ranges.** Names are stored in `settings` and its
  history, and an unknown key is refused on change. A range narrowed later
  makes a stored value, and with it every setting, unreadable (section 5).
- **The step name `sources`.** It is stored in `run_steps`.
- **`@bd/db/bun` and `@bd/db/d1`.** Internal, so cheap to move; named because
  two apps and the scripts import them.

## Risks

- **D1 has no read-only binding** (P4). The guard is code in the site; a
  change that goes around `queryContext` can write. Review checklist 4.
- **P3 on other systems.** The local site cannot read a WAL file nobody else
  has open on macOS. Local mode always has the pipeline open, and the pages
  after it stopped were served by a handle opened before (P8). Linux and
  Windows were not run here: `spike-local.yml` runs no `bun test`, so
  `db-adapters` adds a record to `spike-local.ts`, run on all three. If it
  fails on one, the wiring is planned again.
- **The preview database is already seeded.** The seed is skipped once `runs`
  has a row (`seed.ts`), so the new tables stay empty there until it is
  emptied and seeded again. #248 owns it.
- **`minIntervalMinutes` is a seed, then the desk's.** Scan reads the list's
  value today. When #76 switches it to the table, a list change made in
  between has not reached existing rows; #76 has to say which counts.
- **`MODEL_DRIVER` on Cloudflare is per Worker.** Neither config sets it
  today. Setting it on `bd-pipeline` alone would make `bd-web` say no writer
  is set up.
- **40 statements per front page and 49 per topic, not cached** (P15) until
  #70; `ctx.sources()` takes a few off (P17). Cloudflare's free plan stops a
  request at 50 queries, so a topic page could fail there, and a pipeline run
  (139, 54) does. The owner is on Workers Paid (2026-12-01), where the limit
  is 1000. Someone who deploys their own instance on the free plan (#94) is
  not covered. Local mode has no such limit.
- **Wording.** The 13 drafted descriptions and the drafted categories are the
  agent's until the owner has read them. The list's own name for
  `google_news`, "tech and AI topics", is wider than what its adapter reads;
  this plan does not change it. No category names a trending-links
  list such as `mastodon`; the draft uses `forum`.
- **#316** (`feat/144-edition-queries`, open) changes `editions.ts`,
  `waves.ts`, `checks.ts` and `world.ts`, and the `editionDays` setting, a
  separate change (owner, 2026-12-01), will touch `SettingsSchema`, `editions.ts`, the
  `desk-settings.json` fixtures and `docs/settings.md`. Order: #316, then
  `editionDays`, then `site-settings`. It is not a dependency: whichever
  comes later rebases.
- **Production.** The site shows real scans as soon as the owner approves
  the deploy that holds `wire-site`, with links that answer 404 until their
  issues land (P23): `/about` (#132), `/changes` (#134), `/echoes` (#135),
  `/sources` (#136), `/search` (#142), `/api/v1` (#68). `docs/development.md`
  has the owner put Access on `workers.dev`; whether it is on was not
  checked. Every page has `noindex` (P21). Question 4. Local mode has the
  same links.
- **A read handle that never ends.** `sqliteDatabase` prepares a statement
  per read and does not finalise it. Open, neither memory nor the WAL suffers
  (P25); closed with `close()`, the files stay open until a collection (P27).
  So `readOnlyContent` closes with `close(true)` on every system. The
  pipeline's own `close()` is left as it is: it ends with the process. A
  record in `spike-local.ts` moves the folder right after the last stop; on
  Linux and macOS it cannot fail (POSIX lets an open file move), so only
  Windows proves anything there, and P27's test proves the rest.
- **A file replaced under a running site.** A handle whose first read failed
  is not kept (P33). A good one is, so a readable file swapped for another
  while the site runs fails until a restart. The pipeline holds the old file
  in the same process, so a swap needs a restart anyway.
- **The first deploy, and the first start after an upgrade.** A database with
  finished runs and no source facts shows its run with the groups' ids as
  names, no source in `sources()`, and `source(id)` null, until the next run
  writes the list: up to `runIntervalMinutes` (60) when the current slot has
  already run, locally too. It heals by itself. Deploying `sources-step`
  before `wire-site`, with a run in between, avoids it; a merge alone does
  neither.
- **A long `siteName`.** The masthead's wordmark was one fixed name. The
  setting allows 60 characters; on a phone the wordmark is 38px on one line.
  `site-settings` adds a catalog state with 60 and checks it at 390 and 320.
- **The `downloaded` job** runs the spike with nothing installed; its import
  of the adapter is by path (P26).
- The fixtures and the fake model are what every check here ran on.

## Signs the shape is wrong

Stop and ask the owner, rather than patch around it, when:

- anything but `syncSources` wants to write `source_facts`, `source_texts`,
  `source_members`, `name` or `layer`, or to insert a `source_groups` row
  (the desk and #153 update rows; before there are any, they call it);
- `syncSources` wants to write `enabled` or the interval of an existing row,
  or to know which run calls it;
- a query reads one of the four source tables other than through
  `ctx.sources()`, or needs the list as it was at a slot;
- a query needs the source list itself, or a page needs a group's facts other
  than through `SourceGroup`;
- a value of `SiteMeta` is invented in the query layer because its feature
  does not store it yet, beyond mail and analytics;
- `apps/web` needs the writable handle, a migration, or a pragma that writes;
- the site needs to know whether the pipeline has started, beyond "is there
  a file";
- `@bd/db` without a subpath needs a runtime's types, or `bun/` a package at
  run time;
- a page other than through `RouteContext.fixtures` asks which layer it has,
  or the flag decides anything but the note;
- a third place reads `MODEL_DRIVER` to decide what a page says.

## Challenge

An independent agent challenged sketch A against this record on 2026-12-01.

Round 1: the shape stands; six proven findings, all checked against the code
and all right.

| # | Finding | Settled by |
| --- | --- | --- |
| 1 | `spike-local.yml` runs no `bun test`, so nothing ran the read-only open on macOS or Windows | a named record in `spike-local.ts`, a criterion of `db-adapters` (P19) |
| 2 | #153's switches need `source_groups` rows before the first run, and only the step made them | `syncSources`, exported; the ownership table; a sign. No call for #153 here |
| 3 | Source facts show before their run finishes, against `QueryContext.board`'s comment | the exception is stated (section 4); `site-sources` amends the comment and checks a running and a failed run |
| 4 | "One statement per table per request" had no mechanism and no check; today it is 3 to 5 (P17) | `ctx.sources()`, one SELECT (P16), and the once-per-request test extended |
| 5 | The fixtures' `google_news` does not describe what its adapter reads | P6; its names are not used, its description is a draft |
| 6 | `topic-page.md` and the path in `packages/ports/src/conformance.ts` would be left wrong | `wire-site` and `db-adapters` |

Risks it raised and could not prove:

| Risk | Settled by |
| --- | --- |
| A torn read across the tables while the step commits | gone: one statement (P16) |
| A display datum can stop a run | stays, as the agent's proposal; question 2 (section 3, "Failure") |
| `site-sources` is proved on rows written by hand, not the step's | proved: without the step the seeded contract test fails (P18). `site-sources` now depends on `sources-step` and reads its rows |
| `local-site.test.ts` near midnight | proved (P20): the test starts with a time zone in which it is day |

Round 2 (on e83c909): the shape stands; four proven findings, all checked
against the code and all right.

| # | Finding | Settled by |
| --- | --- | --- |
| 1 | `fixtureNote` is unconditional, so real pages would say "Fixture data." in three languages (P21), and no criterion saw it | `RouteContext.fixtures`, set in `select.ts` (section 7); criteria in `wire-site` for the database, the fresh page and the fixture sets |
| 2 | The "unfinished run" criterion contradicted section 4: names inside finished and past editions change at once (P22) | the criterion, section 4 and the comment `site-sources` writes |
| 3 | The settings' ranges were in no record, and are a one-way door | section 5 holds the eight lines; "One-way doors" |
| 4 | The rules for `packages/db/src/bun` left out `node:`, which it needs | section 6, P12 (TS2591), `db-adapters` |

| Risk | Settled by |
| --- | --- |
| A group out of the list has the "press" icon | true, and today's rule for an unlisted source; stated (section 4) |
| `local-site.test.ts` without `BD_TICK_SECONDS` could run a second slot | it sets 3600, as `local-full-run.ts` does |
| `@bd/db/bun` by name in the `downloaded` job | by path (P26) |
| "An error page" had no criterion | `handle` answers it (section 7, P24); a criterion in `wire-site` |
| Production shows links with no route | listed (P23); question 4 |
| Unfinalised statements, and Windows holding the file | P25; the second `spike-local.ts` record |

Round 3, the last (on 1b825c0): the shape stands, and "done" held end to
end in a scratch build. Two proven findings, both local, both checked and
right. They are fixed here after the round; nobody has challenged the fixes.

| # | Finding | Settled by |
| --- | --- | --- |
| 1 | A file that cannot be opened throws at `open()`, outside `handle`'s try: Bun's developer page on every route, `/health` and fixtures included (P28) | `SiteData.db` is an opener, called in the query layer's callback; the log line is fixed (P29); the criterion has a directory named `content.db` |
| 2 | P25 was wrong: `close()` leaves the files open until a collection (P27) | `close(true)`, on every system; P25 corrected; a test with no collection; the spike moves the folder right after the last stop |

| Risk | Settled by |
| --- | --- |
| `site.ts`'s header, and `Masthead` and its SPEC, which say the wordmark is one name | `wire-site`; `site-settings`, with a long-name state |
| The dependency test planted only what must fail | it also plants what must pass, and `select.ts` |
| `sources-step` said the seed's "no fetched text" test must change | it must not: it reads echoes, topics, summaries and predictions only |

The pull request's review, round 1 (on 9fe77a5): two blocking, both right.

| Point | Settled by |
| --- | --- |
| "Pages of the database and nothing else" was false: every path but `/health` asked for the layer | one line in `site.ts`, the words, and criteria for `/nope`, `/favicon.ico` and `/robots.txt` (P31) |
| C8's source, "owner, #76", is not in #76 | the agent's proposal; a row, and question 3 |
| The try swallowed page bugs | only what reading throws (P32) |
| Finished runs and no source facts | a risk, with the order of deploys |
| A kept handle whose first query failed | not kept (P33); a replaced good file is a risk |
| `editionDays`: who agreed | owner, 2026-12-01 |

## Questions for the owner

1. Three tables beside `source_groups` instead of columns on it? Recommended:
   yes. A column added with a CHECK fails the schema test, and NOT NULL needs
   a made-up default (P10); the tables need neither (P11), and the desk's
   table stays as it is.
2. May a failed sources step fail the run? Recommended: yes, like every other
   step (section 3).
3. The seven limits' defaults, `layer` as the role, the kept `off` page and
   name of a group out of the list, `enabled` and `minIntervalMinutes` being
   the desk's (so the sync leaves them alone), `mastodon` as a forum, and the corrected
   counts: as listed in "Who decided what". Recommended: yes to each.
4. When may production get `wire-site`? Its pages would link to six places
   with no route yet (P23). Recommended: merge it when ready, and approve the
   deploy that holds it once #132, #134, #135, #136 and #142 are in, or
   earlier only with Access confirmed on `bd-web`'s `workers.dev` address;
   and after a run with `sources-step` deployed, if ids for names must not
   show for an hour.

## Answers

The owner answered all four questions with the recommendation
("都按建议", 2026-12-01, after #318 was merged):

1. Three tables beside `source_groups`, not columns on it.
2. A failed sources step may fail the run.
3. Yes to each item of question 3: the seven limits' defaults; `layer` as the
   role; the kept `off` page and the kept name of a group out of the list;
   `enabled` and `minIntervalMinutes` being the desk's, so the sync leaves
   them alone (and constraint C8 with it); `mastodon` as a forum; and the two
   corrected counts. The rows of "Who decided what" and C8 that say "awaiting
   the owner" on those points are the owner's from this date. In the row on a
   group out of the list, what question 3 does not name stays the agent's: that
   its history is kept, how it stops being listed, and how the name is kept.
4. The recommendation, whole: merge `wire-site` when ready, and approve the
   deploy that holds it once #132, #134, #135, #136 and #142 are in, or
   earlier only with Access confirmed on `bd-web`'s `workers.dev` address; and
   after a run with `sources-step` deployed, if ids for names must not show
   for an hour. Each deploy still waits for the owner's approval
   (`AGENTS.md`).

Decided later the same day ("都按建议"): the words of a site that stopped for
longer than `editionDays` are #137's, and `wire-site` (#327) waits for that
issue, so the plan's `wire-site` depends on it.

Not covered by these answers, and still the agent's proposal: every row of
"Who decided what" marked so and not named above, among them the setting names
and their minimums and maximums, the flag that says a page shows fixtures, and
"Everything else below"; and the drafted wording of `source-list`, which the
owner reads in that issue. `siteName`'s default is inherited.
