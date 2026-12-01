# 0021 The site's facts live in the content database

Date: 2026-12-01. Status: proposed; the owner accepts it by merging it.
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
the `editionDays` setting (a separate change already agreed), and preview
bindings (#248, which depends on `wire-site`).

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| Source descriptions per language, category, role, members and member names are stored in the database, written by a pipeline step from its source list | owner, 2026-12-01 |
| Columns on `source_groups` or child tables; migrations only add | owner, 2026-12-01, left to the agent; child tables are the agent's choice |
| `tier` is the role | owner, 2026-12-01 |
| The site name and the seven display limits are settings | owner, 2026-12-01 |
| `overdueGraceDays` is 3 | board 07 ("3 days after its due date") |
| `recentScans` is 48 | board 22 ("The last 48 hourly scans") |
| `siteName` is "Breaker Delta" | inherited: the fixtures' site name |
| `classifiedsShown` 11, `trendRuns` 8, `relatedWaves` 3 | agent's proposal: the largest the `busy` fixtures show, not reviewed |
| `failingAfterMissed` 3 | agent's proposal: the fixtures call 1 missed late and 4 failing, so 2, 3 and 4 all fit; not reviewed |
| `stubDays` 8 | agent's proposal: the fixtures' 11:00 edition of Nov 19 shows a test due Nov 26 18:00, more than 7 times 24 hours later; not reviewed |
| The setting names, and every minimum and maximum | agent's proposal |
| The mail flag comes from #157's delivery configuration, the analytics switches from #155's settings; both off until those exist | owner, 2026-12-01 |
| Whether a writer outside settings exists is passed at start | owner, 2026-12-01 |
| The last issue wires the site; `READ_SOURCE=fixtures` stays | owner, 2026-12-01 |
| The sync never writes `enabled` and `minIntervalMinutes` of an existing row | owner, 2026-12-01 |
| A group out of the list keeps its history and its name, and stops being listed without `enabled` | owner, 2026-12-01; how is the agent's (below) |
| Eight groups' descriptions and categories | the fixtures (#162); two of the counts in them are wrong (P6) |
| Twelve groups' descriptions and categories, in three languages; every member name except the 17 of `official_blogs` and the 2 of `hackernews`, which the fixtures hold | to be drafted by the agent in `source-list`, marked as drafts, for the owner to review |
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
| C8 | `enabled` and `minIntervalMinutes` belong to the desk | owner, #76 |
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
| P6 | The source list against the fixtures | 20 groups, 8 in the fixtures, no role differs; `bluesky` is "40 accounts" there and 7 feeds in the list, `tech_media` "15 outlets" and 16 |
| P7 | `source_groups` after three runs | 0 rows |
| P8 | A site that opens the file read-only on request, started before the pipeline | before it: the placeholder, and no file made; just after: the fresh page; 517 pages, every answer 200, while the run wrote and just after; then 2 topic links for 2 waves up; a setting changed on another connection is read; a write through the site's handle throws `SQLITE_READONLY` |
| P9 | `classifieds` 2, then 11, on the same rows | the front page has 3 boxes, then 12 (the site's own ad is one) |
| P10 | `ADD COLUMN ... CONSTRAINT c CHECK (...)` on `source_groups` | SQLite takes it, but `schema.test.ts` fails: its CHECK reader expects one constraint per line of a CREATE statement. `ADD COLUMN ... NOT NULL` with no default is refused |
| P11 | New tables with the same CHECK | `schema.test.ts` passes (45 tests) |
| P12 | On sketch A, imports that must not be possible | `check-deps` reports `@bd/db/d1` in the local adapter, `@bd/db/bun` in the Worker and in the core, `@bd/db/d1` in the queries, `bun:sqlite` in the D1 adapter. `bun:sqlite` directly under `packages/db/src` passes `check-deps` (the rule covers `bun/` too) and fails `tsc` (TS2307) |
| P13 | Importing `@bd/db/d1` in a program with Bun's types | does not compile (`D1Database` is unknown) |
| P14 | The eight settings added to `SettingsSchema` | the three `desk-settings.json` fixtures fail until they list them |
| P15 | Statements per page through the query layer | on the pipeline's rows `/` 40, `/record` 25, each of 2 topics 49; on the written world of `apps/web/test/world.ts` `/` 35, 11 topics from 5 to 53, one over 50. Cloudflare's limits page (read the same day) says 50 queries per invocation on the free plan and 1000 on the paid one, a `batch()` counting as one; it names no read-only binding. A pipeline run over the fixtures makes 139 port calls, the next 54 |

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
handle(request, vars, { db: content.open(), clock }); // null: the placeholder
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
| One owner | The list in `apps/pipeline`; the tables by one step. `source_groups` has two owners, by column | The list in the package. But the fact "the list the last run scanned" has no owner: each app has the list of its own build |
| What a caller must know | `createDatabaseReadQueries({ db, clock, writerOutsideSettings })` | The same; and whoever removes a group must move it to a retired list |
| Failure and proof | Empty until the first run; then proved by rows (`sql`), by the query checks and on both runtimes | Never empty. A pipeline and a site of two builds disagree, and no check sees it. Deleting an entry type-checks and its echoes turn into an id |
| Invariants | 7: one more table set, one writer. 3: unchanged, `fetch group` stays the unit | 7: nothing to write. 9: no change |
| One-way doors | Three tables and a CHECK | A package both apps build from; an editor (#76, #153) then needs A's tables anyway, with this package as a second source to take out |
| A newcomer's guess | A change to a group is made in the list; `schema.ts` says who writes each table | A change is made in the list; `source_groups` next to it still has `name` and `layer` that nothing fills |

B is smaller (no migration, no step) and loses on the owner's requirement:
a group taken out of the list must keep its name, which B leaves to a
person's memory. It also fights the code: `echoes.ts` must import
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
/** Written by the sources step only. */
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
| `source_facts`, `source_texts`, `source_members`; `source_groups.name`, `.layer` | the sources step |
| `source_groups.enabled`, `.min_interval_minutes` | the desk (#76); the step sets them on the row it inserts, `enabled` true and the list's interval, and never after |
| settings | `apps/pipeline/src/core/settings.ts` |

### 3. The sources step

```ts
// apps/pipeline/src/core/sources.ts
export interface SourcesOutput { listed: number; written: string[]; delisted: string[] }
export function sourcesStep(deps: { groups: readonly ListedGroup[] }): Step; // name "sources"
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

### 4. The query layer

`SiteFacts` is deleted.

```ts
export interface QueryDeps { db: Database; clock: Clock; writerOutsideSettings: boolean }
export type SourceFacts = Pick<SourceGroup, "id" | "name" | "description" | "role" | "category" | "members">
  & { memberNames: readonly string[]; listed: boolean; enabled: boolean };
```

- A source is a `source_groups` row of layer 1 or 2 with a `source_facts`
  row. `sources()` and search hold the listed ones, by layer, then id.
  `members` is the number of its member rows.
- A group out of the list is in no list and no count. `source(id)` still
  answers for it, with the state `off` (the contract's word for a group that
  is not read), so a link from an old echo is not dead. Its echoes keep its
  name: `groupNames` reads every row of `source_groups`.
- The site name and the limits are read from `ctx.settings()`.
- `siteMeta` reports mail and analytics off from one constant that says why:
  neither feature exists. #157 and #155 replace it with what they store.

### 5. Settings

In `SettingsSchema`: `siteName`, `trendRuns`, `relatedWaves`,
`classifiedsShown`, `recentScans`, `failingAfterMissed`, `stubDays`,
`overdueGraceDays`, with the values in "Who decided what". They apply at the
next request, as the query layer reads the settings once per request.

### 6. The adapters' home

`@bd/db/bun` (`sqliteDatabase`, `CONTENT_FILE`, `readOnlyContent`) and
`@bd/db/d1` (`d1Database`): subpath exports, one folder each, one tsconfig
each (`types: ["bun"]`, `types: ["@cloudflare/workers-types"]`), one
`check-deps` rule each. `@bd/db` itself keeps `types: []`.

```ts
export const CONTENT_FILE = "content.db";
export interface ReadOnlyContent {
  /** Opened read-only at the first call that finds the file; null while there is none. */
  open(): Database | null;
  close(): void;
}
export function readOnlyContent(dataDir: string): ReadOnlyContent;
```

The site's local adapter may import `@bd/db/bun` and not `@bd/db/d1`; the
Worker the reverse (P12). The local path gains no Cloudflare code (C2).

### 7. Wiring

```ts
// apps/web/src/select.ts
export interface SiteVars { READ_SOURCE?: string; FIXTURE_SET?: string; MODEL_DRIVER?: string }
export interface SiteData { db: Database | null; clock: Clock }
export function handle(request: Request, vars: SiteVars, data?: SiteData): Promise<Response>;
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
- A database with no tables, or stored settings the schema refuses, is an
  error page, not a placeholder: hiding it would show an old state as normal.
- `writerOutsideSettings` is `MODEL_DRIVER` set and not empty, the variable
  the pipeline reads; the launcher passes it to both.
- `bd-web` binds `DB` to `bd-content` at the top level only. Its `previews`
  block stays empty until #248; a preview shows the placeholder, as today.
- The site closes its handle in `stop()`, after the pipeline (as the launcher
  stops them today).

## One-way doors

- **The three tables and their names.** Migrations only add.
- **The category CHECK.** A thirteenth category needs a new table or a
  two-release change, as for every enum column here.
- **`layer` as the role.** Once rows mean it, a third role is a new column.
- **`delisted_at` and the kept page.** Links to a group out of the list stay
  valid; taking that back breaks them.
- **The setting names.** They are stored in `settings` and its history, and
  an unknown key is refused on change.
- **The step name `sources`.** It is stored in `run_steps`.
- **`@bd/db/bun` and `@bd/db/d1`.** Internal, so cheap to move; named because
  two apps and the scripts import them.

## Risks

- **D1 has no read-only binding** (P4). The guard is code in the site; a
  change that goes around `queryContext` can write. Review checklist 4.
- **P3 on other systems.** The local site cannot read a WAL file nobody else
  has open on macOS. Local mode always has the pipeline open, and the pages
  after it stopped were served by a handle opened before (P8). Linux and
  Windows were not run here; `spike-local.yml` runs the executable on all
  three.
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
  #70; the sources reads add up to three to a page that names a source. On
  Cloudflare's free plan a topic page can pass the limit of 50 and fail. The
  pipeline's own runs already pass it (139, 54), so the hosted instance
  needs the paid plan with or without this plan; which one the account has
  was not checked. It is the owner's to confirm before the deploy that holds
  `wire-site`. Local mode has no such limit.
- **Wording.** The 12 drafted descriptions and the categories are the
  agent's until the owner has read them. No category names a trending-links
  list such as `mastodon`; the draft uses `forum`.
- **#316** changes `editions.ts`, `waves.ts`, `checks.ts` and `world.ts`;
  whichever of it and `site-settings` lands second resolves the conflict.
- The production site shows real scans as soon as the owner approves the
  deploy that holds `wire-site`.
- The shape has not been challenged by an independent agent yet (`brief`,
  step 5). It is to be, before this record merges.

## Signs the shape is wrong

Stop and ask the owner, rather than patch around it, when:

- a second module wants to write `source_facts`, `source_texts`,
  `source_members`, or `name` and `layer`, or the step wants `enabled`;
- a query needs the source list itself, or a page needs a group's facts other
  than through `SourceGroup`;
- a value of `SiteMeta` is invented in the query layer because its feature
  does not store it yet, beyond mail and analytics;
- `apps/web` needs the writable handle, a migration, or a pragma that writes;
- the site needs to know whether the pipeline has started, beyond "is there
  a file";
- `@bd/db` without a subpath needs a runtime's types;
- a third place reads `MODEL_DRIVER` to decide what a page says.
