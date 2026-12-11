# Lessons

Mistakes made while building Breaker Delta, kept so they are not repeated.
How to add, scope and retire entries: `docs/development.md`. Newest first.
Each rule applies only within its scope.

## L45 No Babel-family tooling

- **Date:** 2026-12-10. **Status:** active.
- **What happened:** #286 moved `scripts/check-ui.ts` to `@babel/parser`
  and added `@babel/parser` and `@babel/types` as dev dependencies. The
  owner does not allow Babel-family tooling here: it is slow, JavaScript-
  based tooling against a Bun-native, fast toolchain (#302).
- **Rule:** No `@babel/*`, `babel` or `babel-*` package, directly or
  through another dependency. To parse TypeScript or JSX in a script, use
  `oxc-parser` (what `check-ui` uses) or Bun's own transpiler.
- **Scope:** every `package.json` in the workspace, and `bun.lock`.
- **Check:** `babel` in `scripts/check-deps.ts` fails on such a package in
  a manifest or in `bun.lock`.
- **Evidence:** #286, #302.

## L44 On D1 a page takes as long as its longest chain of statements

- **Date:** 2026-12-10. **Status:** active.
- **What happened:** Every public page took 0.7 to 1.1 seconds on a cache
  miss (#514). Each statement is a round trip from the Worker to D1, about
  20 ms each on the official instance, and the query layer and the pages
  awaited one statement after another: the front page sent 46 in a row,
  the About page 22. Local SQLite answers in microseconds, so nothing
  showed it before production.
- **Rule:** In `packages/queries` and a page's reads, a statement that
  does not need another's rows goes out with it (`Promise.all`). Keep a
  drizzle query in a promise of its own (`Promise.resolve(query)`) before
  handing it to two awaits: a builder runs again on every `then`.
- **Scope:** `packages/queries/src`, `apps/web/src/core/pages`.
- **Check:** none. To measure, wrap the Database port so each statement
  waits 20 ms and time a page (numbers in #514's pull request).
- **Evidence:** #514; production timings of 2026-12-10.

## L43 A migration a preview applied keeps its name and text, even before develop has it

- **Date:** 2026-12-09. **Status:** active.
- **What happened:** #502 (issue #453) pushed `0014_run_retries.sql`, and
  its preview applied it to the shared preview database. `develop` then
  merged `0014_without_rowid.sql` (#499), so merging `develop` into the
  branch renumbered the retry migration to `0015_run_retries.sql`. The next
  preview tried to apply 0015 and failed with "duplicate column name:
  retries": wrangler skips a migration by name, and the columns were
  already there under the old name. Every later PR's preview would fail the
  same way once it merged.
- **Rule:** A migration name a preview has applied is fixed. When `develop`
  takes its number, the renumbering PR also gets the preview database's
  `d1_migrations` row renamed to the new name, by the owner (the agent has
  no preview token), before it merges. L36 already says a migration on
  `develop` is never edited; this covers the same mistake one step earlier.
- **Scope:** `packages/db/migrations` in a PR whose preview has run.
- **Check:** none. The `preview` job fails on the PR that renumbers, which
  is how it was caught.
- **Again (2026-12-11):** PR #585 added `legacy_slug` to its own
  `0016_imported_topics.sql` after an earlier push's preview had applied
  0016, and the next preview failed with "table topics has no column named
  legacy_slug". The text of a migration a preview applied is fixed too: a
  change on the same branch is a new file (0017 there), as L36 says for
  `develop`.
- **Evidence:** the `preview` job on 2a7094c (#502) and on cbbae2f (#585).

## L42 A changed default does not reach a stored settings key

- **Date:** 2026-12-09. **Status:** active.
- **What happened:** The production settings row was seeded at M0
  (2026-11-22), when `assignProviders` and `summarizeProviders` defaulted
  to `[]`. #52 changed the defaults to working chains, but the row stores
  the whole JSON, so only keys missing from it read as their default. With
  both keys set as Worker secrets, the pipeline called no model and formed
  no topics, and the desk could neither show nor fix it; the owner
  approved a one-time manual write on #54 (#451).
- **Rule:** A change to a setting's default reaches new installations
  only. When an existing instance should follow it, the same PR gives it a
  path that needs no hand-written row (a desk action, or a migration the
  owner approves), and says so in `docs/settings.md`.
- **Scope:** changes to defaults in `SettingsSchema`
  (`packages/contracts/src/model.ts`), above all ones a run cannot work
  without, such as the model chains.
- **Check:** for the chains, the desk warns about an empty or keyless chain
  and offers "Use the default model chains"
  (`apps/pipeline/test/setup.test.ts`, "the default model chains from the
  desk"); no check covers other keys.
- **Evidence:** #451, the manual write recorded on #54.

## L41 Run the whole job once on the plan production uses before relying on it

- **Date:** 2026-12-09. **Status:** active.
- **What happened:** The official instance ran on Workers Free until
  2026-12-08, when the `10:00 UTC` run failed: 11 of 17 fetch groups and
  `publish` hit "Too many subrequests by single Worker invocation" (#54).
  Free allows 50 external subrequests per invocation, and one run fetches
  more URLs than that before any model call. No end-to-end run had been
  tried on that plan: the M0 spike probe (`docs/spikes/m0.md`) sent one
  request per group, which shows reachability, not a run's worth of
  requests. The deploy guide asked for Workers Paid for other reasons (a
  compressed size limit Cloudflare no longer has, and CPU), so nothing
  pointed at subrequests (#452).
- **Rule:** Before a deploy guide, a spike result or a plan says the hosted
  instance works, run one full run (every step, every group) on the plan
  and limits production uses, and write down the limits the run touches
  with the date they were read. A probe of one request per thing proves
  reachability only.
- **Scope:** `docs/deploy-cloudflare.md`, `docs/spikes/`, and any change
  that adds fetch groups, model calls or writes per run.
- **Check:** none yet. A run does not count its subrequests; once it does
  (#452's optional item, for #55), a test can hold one run's count under
  the plan's limit.
- **Evidence:** run `10:00 UTC` on 2026-12-08 on the official instance
  (#54); the owner moved to Workers Paid the same day.

## L40 D1 refuses a compound SELECT of more than 5 terms; local SQLite does not

- **Date:** 2026-12-09. **Status:** active.
- **What happened:** The review of #462 asked for a set-based form of the
  retention step's "may this topic be deleted" test, and it became one
  `NOT IN (... UNION ...)` of seven terms. Every test passed on
  `bun:sqlite`; the `cloudflare` job's smoke run failed in `retention` with
  "too many terms in compound SELECT". D1 allows at most 5 terms in one
  compound SELECT (measured on Miniflare: 5 passes, 6 fails); SQLite's
  default is 500.
- **Rule:** No compound SELECT (`UNION`, `UNION ALL`, `INTERSECT`,
  `EXCEPT`) of more than 5 terms in SQL that can run on D1. Split it into
  separate `NOT IN` / `IN` / `EXISTS` clauses.
- **Scope:** SQL in `apps/*/src` and `packages/*/src` that can run on D1.
- **Check:** `d1Limited` (`apps/pipeline/test/helpers.ts`) refuses a
  compound SELECT over 5 terms in any test that wraps its database with it
  (the retention and desk deletion tests do); the `cloudflare` CI job runs
  every step on Miniflare's D1 (`scripts/cloudflare-smoke.ts`).
- **Evidence:** `cloudflare` job on ea3f54c (#462); fixed in the next commit.

## L39 D1 refuses a LIKE pattern over 50 bytes; local SQLite does not

- **Date:** 2026-12-08. **Status:** active.
- **What happened:** The first production runs that called a model failed
  in `assign` with "Failed query: select "slug" from "topics" where ... LIKE
  ?": `freeSlug` matched `<base>-%`, and a topic name made a base of more
  than 48 bytes (bases go up to `MAX_SLUG`, 60). D1 limits a LIKE or GLOB
  pattern to 50 bytes; `bun:sqlite`, used by every test and local mode,
  allows 50,000, so no test failed. `packages/queries/src/search.ts`
  already avoided LIKE for this reason; the desk's topic search did not.
- **Rule:** No `LIKE` or `GLOB` with a bound pattern that can exceed 50
  bytes in code that runs on D1. Match a prefix with a range
  (`>= p AND < next`) and a substring with `instr`.
- **Scope:** SQL in `apps/*/src` and `packages/*/src` that can run on D1.
- **Evidence:** run `20261208T1400` on `bd-content`; fixed in this PR,
  tests in `apps/pipeline/test/assign.test.ts` ("freeSlug") and
  `desk-reads.test.ts`.

## L38 A token permission named "Read" may not cover an export

- **Date:** 2026-12-06. **Status:** active.
- **What happened:** #438 documented the export workflow's Cloudflare token
  as D1 Read, reasoning that an export only reads. Cloudflare's API page
  for the D1 export call names no permission, and no run tried it. The
  first real run after the owner set it up failed at `wrangler d1 export`
  with "Authentication error [code: 10000]": the call starts an export job
  (a POST), which D1 Read is refused. The review of #438 had flagged this
  as unproven (note 3); the setup's "run it once by hand" step caught it.
- **Rule:** Do not infer a permission from what a call means ("export
  reads"). When the provider's docs name none, say so in the setup and
  make the first manual run part of it, as L18 asks; until a run passes,
  write the permission as unverified.
- **Scope:** tokens in `.github/workflows/*.yml` environments and in
  `scripts/cf.sh`.
- **Evidence:** the `export` workflow's first run on 2026-12-06; fixed by
  documenting D1 Edit.

## L37 Brief the check author on how onus runs a check, and run `check` before the first push

- **Date:** 2026-12-06. **Status:** active.
- **What happened:** three check authors' checks passed `onus lock` and then
  could not do their job:
  - #417 (m6-02a): the checks imported `bun`, and `onus verify` runs a
    `.mjs` with `node` (`Cannot find package 'bun'`).
  - #422 (m6-03): the check passed a preload as
    `BUN_OPTIONS="--preload <path>"`. Bun 1.4.2 refuses the space form
    under `bun run` and prints its usage instead of running the script, so
    the check failed a working drill.
  - #421 and #422: the locked checks were not formatted. #421's CI `check`
    failed on lint after the push (organize imports and format, both in
    the locked m6-07 check); #422's was caught by `bun run check` before
    its push. Both were fixed by excluding the folder in `biome.json`.

  The first two locks had to be thrown away and made again, with the work
  cherry-picked onto the new plan commit. Separately, on #420, merging
  `develop` made `onus verify` report tamper because `develop` had deleted
  a test file that existed at the plan commit (`d178b50f`).
- **Rule:** The author's brief says three things:
  - a numbered `.mjs` must run under `node <file>`, with Bun-only parts in
    a helper run as a `bun` child;
  - a preload goes through `BUN_OPTIONS` as `--preload=<path>`;
  - the folder is formatted with `bunx biome check --write` before the
    author finishes.

  Before a check is locked, run it once with `node` and read why it fails.
  After the plan commit and before the first push, run `bun run check`. A
  locked check that biome would reformat gets its folder excluded in
  `biome.json` (as for m2-11), never reformatted, since that is tamper.
  A tamper that names only files `develop` changed after the plan commit
  is not the branch's: say so in the PR and keep the last passing evidence.
- **Scope:** every onus sprint in this repository.
- **Check:** none. `onus lock` only checks that a check fails before the
  work, not why it fails.
- **Evidence:** #417, #420, #421, #422.

## L36 Never edit a migration once it is on develop

- **Date:** 2026-12-06. **Status:** active.
- **What happened:** `a48fb93b` (#79) added `review_attempts` to
  `0006_evidence.sql`, which the preview database had already applied.
  wrangler skips a migration by name, so that database never created the
  table, and the preview seed failed with `no such table: review_attempts`
  (#402). Any database that applied 0006 first, production included, lacks
  it too. `0008_review_attempts.sql` creates it.
- **Rule:** A migration on `develop` is never edited. A change is a new
  migration file, even when the earlier one has not been deployed anywhere
  you know of: previews and local data folders apply migrations too.
- **Scope:** `packages/db/migrations`.
- **Check:** `packages/db/migrations/SHA256SUMS` holds each file's hash;
  `apps/pipeline/src/local/migrate.test.ts` fails when a file's text and its
  line differ, so an edit shows in review as a changed line.

## L35 Measure an index on the data that makes it work hardest

- **Date:** 2026-12-01. **Status:** active.
- **What happened:** #315 (issue #57) added an index on `scan_results
  (group_id, slot)` and measured it on scans with some misses, where the last
  missed scan is found at once (0.7 ms). For a source that never missed, the
  common case, the query walked all of its scans: 42 ms in the review, 0.4 ms
  with `ok` in the index. The independent review found it
  ([comment](https://github.com/daiyanze/breaker-delta/pull/315#issuecomment-7300015755)).
- **Rule:** Before adding an index, list the columns the query filters on and
  time it on data where each filter matches nothing, everything and one row
  in many, not on one generated mix. Migrations only add, so do it before
  the merge.
- **Scope:** `packages/db/migrations`, `packages/db/src/schema.ts` and the
  queries that use the index.
- **Evidence:** round 1 of the review on #315; fixed in the same PR
  (`2b83473`).

## L34 Open every baseline that is new or moved before committing it

- **Date:** 2026-11-30. **Status:** active.
- **What happened:** #305 (issue #133) committed 264 new screenshot
  baselines after its writer opened four of them. The `long` state's desktop
  shot showed the title split in the middle of a word ("internationalis /
  ation"), so the baseline recorded the bug and the `screenshots` job passed
  on it. The independent review found it
  ([comment](https://github.com/daiyanze/breaker-delta/pull/305#issuecomment-7274094769)).
- **Rule:** A new baseline is not evidence until someone has looked at it.
  Open every new or moved shot before committing it (a contact sheet per
  state will do), the states with long text first, and write in the PR how
  many were opened.
- **Scope:** `apps/web/screenshots/linux`.
- **Evidence:** rounds 1 and 2 of the review on #305; fixed in the same PR.

## L33 Before taking a size from a board, look up the token the design system gives that role

- **Date:** 2026-11-27. **Status:** active.
- **What happened:** #294 (issue #122) set notice titles in `kicker`, the
  size the board showed. `design/system/tokens.json` assigns
  `clip-headline` to notice titles, and `kicker` only to the line above the
  lead headline. The issue says the design system wins over a board. The
  independent review found it
  ([comment](https://github.com/daiyanze/breaker-delta/pull/294#issuecomment-7221643626)).
- **Rule:** Before taking a type size, colour or spacing from a board, find
  the role (notice title, kicker, caption) in `design/system/tokens.json`'s
  `usage` text and use the token it names. A board that differs is a
  question for the owner, not a source.
- **Scope:** components in `packages/ui/src` and the issues that build them
  from a board.
- **Evidence:** the review on #294.

## L32 A claim about behaviour under a condition needs the run that shows it

- **Date:** 2026-11-27. **Status:** active.
- **What happened:** #293 (issue #113) said that with JavaScript off a
  favicon that fails to load leaves its tile empty. Headless Chromium with
  JavaScript off showed the browser's broken-image mark instead. The
  independent review found it by running that case
  ([comment](https://github.com/daiyanze/breaker-delta/pull/293#issuecomment-7220866792)).
  It is L22's mistake in the UI: the claim named a condition and no run
  showed it.
- **Rule:** When a PR or a comment says what a page does under a condition
  (JavaScript off, an image that fails, a narrow screen, a missing
  setting), run that exact condition in a browser and say how, or remove
  the claim.
- **Scope:** PR descriptions, component `SPEC.md` files and comments in
  `packages/ui/src` and `apps/web/src`.
- **Again:** 2026-11-30, in three component `SPEC.md` or CSS claims that
  review blocked: #305 ("as the boards' flex row does"), #311 (a state said
  to hold a Japanese correction that held none) and #312 (tracking said to
  be the tier's at every width). Written down and repeated, so it is the
  next to enforce: a check that every state a `SPEC.md` names exists in the
  states file would have caught the second.
- **Again:** 2026-12-01, not blocking, in #314 (issue #146): its `SPEC.md` and
  description said a replaced drawing changes only `delta.tsx` or
  `breaker.tsx`; the review changed one point and a test failed
  ([comment](https://github.com/daiyanze/breaker-delta/pull/314#issuecomment-7299597381)).
- **Again:** 2026-12-02, blocking, in #335 (issue #116): a comment and the
  description said a copied edition link "keeps showing that run". The review
  moved the clock on a database: 200 at six days, 404 at seven
  ([comment](https://github.com/daiyanze/breaker-delta/pull/335#issuecomment-7315449466)).
  The condition was time, which a run at one fixed clock cannot show.
- **Evidence:** the reviews on #293, #305, #311, #312, #314 and #335.

## L31 A design value is a token, not a literal in a component's CSS

- **Date:** 2026-11-27. **Status:** active.
- **What happened:** #291 wrote a design value as a literal in a
  component's CSS instead of in `packages/ui/src/tokens/supplement.ts`
  (ADR 0020, section 5), and review blocked it
  ([comment](https://github.com/daiyanze/breaker-delta/pull/291#issuecomment-7220718710)).
  The same mistake was a nit in #289 (`10vw` and `0.9em` in
  `Masthead.css`) and in #294 (`font-weight: 500`). `scripts/check-ui.ts`
  flags only `px` and `rem` lengths (`size`), so all three passed `check`.
- **Rule:** A value that comes from the design (a length in any unit, a
  weight, a ratio) is read from `tokens.json` through `@bd/ui/tokens`, or
  added to `supplement.ts` with its reason. A component's CSS holds only
  `var(--...)` for it.
- **Scope:** `.css` files and style objects in `packages/ui/src/primitives`
  and `packages/ui/src/patterns`.
- **Check:** none yet. It repeated three times while written down, so by
  "A repeat is a level-up" (`docs/development.md`) it is the next to
  enforce: widen `scripts/check-ui.ts`'s `size` rule to `vw`, `vh`, `em`,
  `%` and other units and to `font-weight` numbers, with a test that plants
  each one. Not built in the PR that added this lesson.
- **Evidence:** the reviews on #289, #291 and #294.

## L30 Build only what the issue names

- **Date:** 2026-11-27. **Status:** active.
- **What happened:** #288 (issue #115) built its component and also wired
  issue #123's front-page band, its first use. Review blocked it under "one
  concern per PR"
  ([comment](https://github.com/daiyanze/breaker-delta/pull/288#issuecomment-7220199361)).
- **Rule:** Build what the issue names. When a component's first use
  belongs to another issue, leave the wiring to that issue and show the
  component through its states file and the catalog instead.
- **Scope:** every PR, especially `packages/ui` components and the pages
  that use them.
- **Evidence:** the review on #288.

## L29 A check that moves from text to a syntax tree covers every node shape the text matched

- **Date:** 2026-11-27. **Status:** active.
- **What happened:** #286 replaced `check-ui`'s line lexer with a parser
  and read a style object's `fontFamily` only when its value was a string
  node. `"Georgia" as const` is a `TSAsExpression`, so a font name the lexer
  had caught passed. The independent review found it with a probe.
- **Rule:** When a check stops matching text and starts reading a syntax
  tree, list the node shapes that hold the same text (wrappers such as
  `as`, `satisfies`, `<const>`, `!`) and test each one, against the old
  check as well as the new.
- **Scope:** scripts under `scripts/` that read source code.
- **Check:** `scripts/check-ui.test.ts` ("a style object's font is read
  through as const, satisfies, <const> and !"), run by `bun run check`.
- **Evidence:** the round 1 review on #286, at `964e8a2`.

## L28 A rule in an ADR or a README is not kept until a check runs it

- **Date:** 2026-11-27. **Status:** active.
- **What happened:** ADR 0020 and `packages/ui/README.md` say every
  component folder has a `SPEC.md`. When `scripts/check-ui.ts` (#259) first
  ran, `Band` and `LanguageMenu` had none, and `ThemeSwitch`'s followed no
  template. Each had passed review.
- **Rule:** A rule about what every file or folder holds gets a check in the
  PR that states it, or the PR names the issue that will add one.
- **Scope:** ADRs, package READMEs and templates that say "every".
- **Check:** `scripts/check-ui.ts` (`component`), run by `bun run check`.
- **Evidence:** the first run of `check-ui` on #259; fixed in the same PR.

## L27 Run an acceptance criterion before writing it into a plan

- **Date:** 2026-11-26. **Status:** active.
- **What happened:** the plan in #262 (ADR 0020) had three criteria that
  could not pass as written: a `find` over `apps` for `.css` files in an
  issue that itself writes one there; "the existing tests pass" against
  output a probe had already shown to differ; and an executable "shown with
  the verify-local procedure", which only drives the launcher from source.
  The challenge rounds read the shape, not the criteria; review round 1
  found each by running it. Round 2 found more of the same kind (a
  criterion already true before any work, a script with no path).
- **Rule:** A criterion that names a command or a procedure is run before it
  is written: against today's tree, and against what the issue itself will
  produce. A criterion that names a procedure says what that procedure
  drives, and one that is already true today is not a criterion.
- **Scope:** `docs/plans/*.yaml`, issue bodies, acceptance criteria in ADRs.
- **Evidence:** review rounds 1 and 2 on #262; fixed in the same PR.

## L25 Say what a change does under the default run, not only under verify-local

- **Date:** 2026-11-25. **Status:** active.
- **What happened:** #250's description said "local mode and verify-local
  fetch nothing real". Only verify-local forces `BD_SOURCES=fixtures`; a
  default `bun run local` scans real sources, so the new enrich step fetches
  real evidence pages there and stores their text in local blobs. The same
  PR's fetcher also accepted loopback and private hosts. Review round 1
  blocked on the sentence and flagged the hosts.
- **Rule:** When a step makes a new kind of outbound request, state what it
  does under each way the app runs (`bun run local` with its defaults,
  verify-local, Cloudflare), from the adapter's code, and check which hosts
  it can reach.
- **Scope:** pipeline steps that fetch, and PR descriptions that describe
  local mode.
- **Check:** `isPublicHost` tests in `apps/pipeline/test/page.test.ts`
  refuse loopback, private and link-local hosts and redirects to them.

## L24 A try that guards a model call holds only the model call

- **Date:** 2026-11-25. **Status:** active.
- **What happened:** #251 wrote the assign step's usage rows inside the
  `try` around `driver.assign`. A database error there was counted as a
  failed model batch: the valid answer was dropped and the step ended
  `done`. Review round 1 found it with a trigger that refuses the insert.
- **Rule:** A `catch` that turns a model failure into "try again next run"
  wraps the model call alone; database writes go after it, so their errors
  fail the step (L6).
- **Scope:** model steps in `apps/pipeline/src/core` (assign, summarize).
- **Check:** "a usage row that cannot be written fails the ${task} step, not
  the model call (L6)", run for each model step, in
  `apps/pipeline/test/usage.test.ts`.

## L23 Test a tool on a database in the state the app leaves it

- **Date:** 2026-11-24. **Status:** active.
- **What happened:** #240's `rebuild` copied `content.db` into memory. Local
  mode keeps that file in WAL mode (`apps/pipeline/src/local/server.ts`); the copy kept the WAL
  header bytes and its first write failed with `SQLITE_CANTOPEN`. The tests
  wrote the file with `VACUUM INTO`, which is not WAL, so they passed. Review
  round 1 found it on a database built by `startPipeline`'s settings.
- **Rule:** A command that reads the app's data file is tested on a file
  opened the way the app opens it (journal mode, pragmas), not only on one a
  test wrote another way.
- **Scope:** commands and scripts over `content.db` or other local data.
- **Check:** "works on a file in WAL mode" in
  `apps/pipeline/test/rebuild.test.ts`.

## L22 A comment's "never" or "no X when Y" needs the test for Y

- **Date:** 2026-11-24. **Status:** active.
- **What happened:** #238's changes step said a wave "back up after being
  flat has no change yet". The code only looks at the point 24 hours back,
  so a wave that was up then, flat in between and up now is measured, and
  can be written as rising. The PR's own test showed that case and was named
  for something else. Review round 1 blocked on it.
- **Rule:** When a doc comment or a PR says when a rule does not fire, write
  the test for that exact case, or remove the claim.
- **Scope:** header comments of `apps/pipeline/src/core` steps and
  `packages/core` rules, and PR descriptions.
- **Again:** 2026-12-01, not blocking, in #315 (issue #57): a comment said no
  part of drizzle the query layer uses writes, and the tests sent writes
  through `run` and `batch` only. The review emptied a table through
  `values`
  ([comment](https://github.com/daiyanze/breaker-delta/pull/315#issuecomment-7300015755)).
  Now a test sends 16 texts through every method (`apps/web/test/queries.test.ts`).
- **Evidence:** review rounds 1 and 2 on #238, fixed in ff46719; round 1 on
  #315, fixed in `d7ab032`.

## L26 Before writing a field an invariant names, find the step the invariant ties it to

- **Date:** 2026-11-24. **Status:** active. Numbered L21 until 2026-11-25,
  when the lessons refresh found two entries with that id; this, the newer,
  was renumbered.
- **What happened:** #237's compute step set `topics.formed_at`, the "wave
  forming" that invariant 5 says is written in the same batch as the
  prediction. The prediction comes from the model in a later step (#34), so
  the two could never share a batch, and the PR did not say so. Review
  round 1 blocked it; the owner then decided which write counts (#237,
  2026-11-24). The same round found three filters no test exercised.
- **Rule:** When a step writes a column or a row that an invariant or the
  schema docs name, search for every place that names it and check that the
  step's batch can hold what the invariant pairs it with. If not, it is a
  deviation to raise before building (L5).
- **Scope:** `apps/pipeline/src/core` steps, invariants 1, 4 and 5.
- **Evidence:** review comments on #237 (rounds 1 and 2).

## L21 A time bound must be read after the writes it is meant to include

- **Date:** 2026-11-23. **Status:** active.
- **What happened:** #233's review asked the height trial to score "as of
  `--now`", and the fix bounded the query by `first_seen_at <= now`. With
  no `--now`, the script read the clock before `--collect` fetched, so the
  owner's first run stored 5,502 echoes, all stamped a few milliseconds
  after "now", and showed 0. The test seeded rows with fixed times, so it
  never ran collect and query in one command. The owner caught it.
- **Rule:** When adding a time bound, check where its clock is read
  against every write the same command makes before the query, and test
  the whole command with a stand-in for those writes, not only the query.
- **Scope:** scripts and steps that write and then read by time
  (`scripts/`, `apps/pipeline/src/core`).
- **Check:** the test "with --collect and no --now, echoes just collected
  are scored" in `scripts/height-trial.test.ts` (fails with the clock read
  before collect). Fixed in #234.

## L20 Check what a field means in a recorded response, not only that it is there

- **Date:** 2026-11-23. **Status:** active.
- **What happened:** #220 dated Daily Papers by the entry's `publishedAt`,
  taken to be the day a paper was featured. It is the arXiv date; the
  featured day is `paper.submittedOnDailyAt`. The fixture had a date on all
  five items, so the check "every item has a date" passed, while all five
  were featured on the recording day and dated 4 to 13 days earlier. The
  review found it by comparing the two fields in the fixture.
- **Rule:** When an adapter picks one of several candidate fields (dates,
  counts, URLs), compare their values in the recorded fixture against what
  the item should mean, and pin the chosen one with a test where they differ.
- **Scope:** `apps/pipeline/src/sources/adapters`.
- **Evidence:** fixed in #220; the Daily Papers test in
  `apps/pipeline/src/sources/adapters/json-adapters.test.ts` has an entry
  whose arXiv and featured dates differ.

## L19 A drift check compares values, not that a value is there

- **Date:** 2026-11-23. **Status:** active.
- **What happened:** #208's schema test compared each index's "is partial"
  flag but not its WHERE, so a migration index that guarded the wrong event
  type passed it. The schema also typed enums and a version rule that SQL
  never checked, so a raw write could break them. The review found both with
  throwaway edits.
- **Rule:** When a check compares two descriptions of one thing (schema and
  migration, config and docs), compare every property's value, rendered the
  same way on both sides. A rule only one side types (an enum, "published
  has a version") also goes in the side that stores the data.
- **Scope:** `apps/pipeline/test/schema.test.ts`, migrations, any
  two-sided consistency check.
- **Check:** `schema.test.ts` compares WHERE and CHECK text and plants a
  changed one of each.

## L18 Check a token against every call the workflow makes, not the first one

- **Date:** 2026-11-23. **Status:** active.
- **What happened:** after #200 (issue #11), the owner set up the preview
  token as it documented, with Workers Scripts Edit, and Previews were
  created with it from #199 on. The `cleanup`
  job, which runs only when a PR closes, deletes the Preview, and Edit
  cannot delete. It failed with "No access to the specified resource" on
  #199 and #201 to #206, and those Previews stayed. The delete loop stops
  at its first failure, so `bd-web`'s Preview was never even tried. Nobody
  saw it, because the job runs after the merge, when no one looks at the
  checks.
- **Rule:** When choosing a token's permissions, list every API call the
  workflow makes (create, update, delete), and run each one once before
  calling the setup done. A job that runs after a merge has its result
  checked once, on the first PR that triggers it.
- **Scope:** `.github/workflows/*.yml` and the tokens in their
  environments; `scripts/cf.sh` scopes.
- **Evidence:** `cleanup/Delete previews` in `preview.yml` runs
  45036876471 (#199), 45037076175, 45037966166, 45038505176, 45040923078,
  45075447737 and 45080746473 (#206). Fixed by the owner on 2026-11-23; the
  rerun of 45080746473 then deleted `pr-206` for both Workers.

## L17 Test a parser with the escapes and neighbours real documents use

- **Date:** 2026-11-23. **Status:** active.
- **What happened:** #206 read feeds with fast-xml-parser but tested only
  `&amp;` and `&lt;`. In 5.11.2 numeric character references (`&#8217;`,
  which WordPress writes for apostrophes) are decoded only with
  `htmlEntities` on, so titles kept them raw. `removeNSPrefix` also let
  `<atom:link>` and `<media:title>` replace the RSS elements. The review
  found both with throwaway inputs.
- **Rule:** When configuring a parser for a standard format, test each
  option against the forms real documents use: every escape kind, and
  elements from other namespaces next to the ones read. It extends L14.
- **Scope:** `apps/pipeline/src/sources` and any code that reads XML,
  HTML or feeds.
- **Check:** the `&#8217;` cases in
  `apps/pipeline/src/sources/adapters/feed-adapters.test.ts` and
  `apps/pipeline/src/sources/adapters/remaining-adapters.test.ts`, and the
  parser tests in `apps/pipeline/src/sources/parse.test.ts`. Fixed in #206.

## L16 Write down who decided each value

- **Date:** 2026-11-23. **Status:** active.
- **What happened:** #202 recorded the owner's choice of three providers,
  then wrote a chain that included a fourth (OpenRouter) and said the chains
  were "chosen by the owner". `docs/settings.md` said every default was the
  owner's, including one the agent had only proposed and others nobody had
  reviewed. The PR description said so; the docs did not. The review caught
  it. It is L5 again, in documents instead of code. It happened again in
  #262: the owner asked whether React libraries stay usable, and ADR 0020
  wrote that the owner "asked to keep [it] open" and allowed a React
  library per island, against ADR 0015, with no row in its own "Who
  decided what" table. A sentence that says the owner asked for or decided
  something now points at its row there, and a question is recorded as a
  question.
- **Rule:** In a decision record, mark every value as the owner's decision
  (with the date), the agent's proposal, or inherited and unreviewed. Never
  widen an owner's decision when writing it down. A PR closes a decision
  issue only when every value in it is the owner's.
- **Scope:** ADRs, `docs/*.md` decision records, settings defaults, issue
  updates, briefs to other agents.
- **Again:** 2026-12-02, in #336 (issue #129), before its review: the brief a
  session gave its writer agent listed `@resvg/resvg-wasm` 2.6.2 as decided by
  the owner, who had only named satori 0.32.0, and ADR 0022 copied it. The
  writer asked, and it was corrected. A brief to another agent is a decision
  record too: give the owner's words, and mark the rest.
- **Evidence:** fixed in #202 (`docs/settings.md` "Decided" column); in #336
  by `899e880`.

## L15 A red job is red even when it is not required

- **Date:** 2026-11-22. **Status:** active.
- **What happened:** #198 put inline styles in every page's `<head>`. The
  verify-local selftest in `spike-local.yml` looks for the front page's
  edition line in what `verify-local get` prints, which was the first 2000
  characters, now all `<head>`. The `local` job went red on #198 and on
  every PR after it, but it is not a required check, so #198 merged and the
  failure surfaced on #200.
- **Rule:** Before calling a PR done, read every failed job, not only the
  required ones. A failure that predates the PR is named in its report with
  the first run that failed.
- **Scope:** every PR, and the `take-case` and `docket` reports (the `onus`
  plugin's skills, which replaced `/next` and `/run`).
- **Check:** "a page is printed from <body>, however long its <head> is" in
  `scripts/verify-local.test.ts`. Fixed in #201.

## L14 Read a standard format with its parser, and check names against the runtime's own

- **Date:** 2026-11-22. **Status:** active.
- **What happened:** #199 checked skill frontmatter with a regex. The review
  showed it passed files a YAML parser rejects (`description: Use when: x`,
  `description: ""`, a list), which Pi then drops. It also showed that a
  project skill named `run` with `disable-model-invocation` made Claude
  Code list its own bundled `run` skill to the model instead. Reading a
  format with hand-written rules repeats L11. It happened again in #211:
  the relative-import check read TypeScript with a regex, and two review
  rounds found forms it missed (`./x.bun` for `x.bun.ts`, `./x.js`,
  `import(p, { with })`, template `require`, symlinks). The third round
  showed Bun's parser itself reading differently from the build: it drops
  `import { type X } from`, which `verbatimModuleSyntax` keeps, and its tsx
  loader rejects `.ts` generics.
- **Rule:** When a check reads YAML, JSON, source code or another standard
  format, use the parser the consumers use, and test it with inputs that
  parser rejects or reads differently. Before naming a skill or command, check the name against what
  each runtime already ships.
- **Scope:** checks and scripts that read config, frontmatter or source
  code; names of skills (since 2026-11-24 they come from the `onus`
  plugin, not `.claude/skills/`).
- **Check:** `scripts/agent-files.ts` parses frontmatter with `Bun.YAML` and
  refuses the reserved names `run`, `review` and `code-review` (`RESERVED`);
  `scripts/agent-files.test.ts` covers both. `scripts/check-deps.ts` reads relative imports with
  `Bun.Transpiler.scanImports` and resolves them with `Bun.resolveSync`.

## L13 Check a credential's shape, not only its characters

- **Date:** 2026-11-22. **Status:** active.
- **What happened:** During #10 an account API token was stored in the
  keychain item for the account ID. `scripts/cf.sh` only checked that the
  value used token-safe characters, so it passed it to wrangler, which put
  it in request URLs and printed them in its error output. The token
  reached the chat and wrangler's log files and had to be revoked. A later
  attempt swapped the two values the same way.
- **Rule:** When a wrapper loads several secrets or identifiers, check each
  one against its exact format (length, alphabet), and reject a value that
  has another slot's format. Assume a tool's error output prints any value
  it puts in a URL.
- **Scope:** `scripts/cf.sh` and any wrapper that loads credentials for a
  CLI.
- **Check:** `scripts/cf.test.ts` refuses a token as the account ID (alone
  or swapped with the ID), a wrong-length or upper-case ID, and an account
  ID in the token slot, and asserts the refusal does not echo the value.

## L12 A missing credential must fail, not fall back

- **Date:** 2026-11-22. **Status:** active.
- **What happened:** #188 first told sessions to
  `export CLOUDFLARE_API_TOKEN="$(security find-generic-password ...)"`.
  When the lookup fails, `export` hides its exit status and leaves the value
  empty, and exported variables do not carry over between an agent's shell
  calls. Wrangler then uses the
  owner's stored login, which ADR 0019 forbids. The review found this by
  reading wrangler's auth code.
- **Rule:** Load a credential in the same command that uses it, through one
  wrapper that stops on an empty value. Check which identity a tool falls
  back to when the credential is missing.
- **Scope:** any CLI that has a stored login next to a token variable
  (wrangler, gh, cloud CLIs).
- **Check:** `scripts/cf.sh`, tested by `scripts/cf.test.ts` in `check`.

## L11 Survey the real inputs before writing rules that read them

- **Date:** 2026-11-22. **Status:** active.
- **What happened:** #186 wrote `/next`'s "Depends on" rules for `#n` and
  `M0-03` only. The issues also use bare milestones, milestone ranges and
  code ranges; read literally, the rules would have started #17 while its
  dependency `M0` was open. The review caught it by applying the rules to
  every issue.
- **Rule:** Before writing a parser, a check or written rules that read
  existing data (issues, files, settings), list every distinct form in the
  real data and cover each one. A form that is not covered fails loudly.
- **Scope:** scripts, checks and agent commands that read repository or
  GitHub data.
- **Evidence:** fixed in #186.

## L10 In a `bash -e` step, a false test in a command substitution ends the step

- **Date:** 2026-11-21. **Status:** active.
- **What happened:** In #182, `exe="...$([ "$RUNNER_OS" = Windows ] && echo .exe)"`
  ended the GitHub Actions step on Linux and macOS with exit 1 and no
  output. An assignment's status is its last command substitution's, and
  Actions runs bash with `-e`. The same expression used as a command's
  argument or as an env prefix did not fail, which hid it.
- **Rule:** In workflow `run:` blocks, branch with `if ...; then ...; fi`,
  never with `cond && echo` inside an assignment.
- **Scope:** `.github/workflows/*.yml` and shell scripts run with `-e`.
- **Evidence:** fixed in #182.

## L9 Test the thing a user gets, not the thing CI built

- **Date:** 2026-11-21. **Status:** active.
- **What happened:** #182 ran the spike against the executable on the
  runner that built it, then uploaded it. `upload-artifact` zips files and
  drops the executable bit, so the download would not have run on Linux or
  macOS without `chmod`. The review caught it from the action's docs.
- **Rule:** When a criterion is about what a user receives (a download, a
  package, a deployed page), check the delivered form on a fresh machine,
  not the build output in place.
- **Scope:** Release artifacts, packages, deploys.
- **Check:** the `downloaded` job in `spike-local.yml`.

## L8 Read the installed version's API before writing against a library

- **Date:** 2026-11-21. **Status:** active.
- **What happened:** #179 wrote the Miniflare calls from memory of v3/v4.
  The lockfile has Miniflare 5 (beta), whose options moved under
  `workers[].config`. Two CI rounds failed before the source was read; it
  offers `convertV4MiniflareOptions` for the flat shape.
- **Rule:** Before calling a dependency, check the version in `bun.lock` and
  read that version's types, source or changelog. Memory of an older major
  version is not documentation.
- **Scope:** any code against a third-party package, especially pre-1.0,
  beta or recently bumped ones.
- **Evidence:** CI runs on #179.

## L7 Prove a new guard catches a violation where it is meant to

- **Date:** 2026-11-21. **Status:** active.
- **What happened:** #178 said its check-deps rules keep Cloudflare off the
  local path. The rules covered `src/local`, but not `apps/web/src/select.ts`,
  which is on the same path, and a rule naming a single file was silently
  skipped. The independent review found it with a throwaway tree.
- **Rule:** When a PR claims a check enforces something, add a test that puts
  a violation in every place the claim covers and shows the check reports it.
- **Scope:** `scripts/check-deps.ts`, lint and type configurations, any guard.
- **Check:** "local mode may not reach for wrangler or Cloudflare" in
  `scripts/check-deps.test.ts` plants a violation in
  `apps/web/src/select.ts`. Fixed in #178.

## L6 Every way a step can fail must end in the step's failure record

- **Date:** 2026-11-21. **Status:** active.
- **What happened:** In #177 the runner serialised a step's output outside
  the retry `try`. An output that cannot be serialised would have thrown out
  of `runSlot`, leaving the run `running` and retried after every lease
  expiry, never marked failed. The independent review found it.
- **Rule:** In the runner and in steps, everything between "the step
  started" and "the step's result is stored" sits inside the failure
  handling, so a failure is recorded, never escapes.
- **Scope:** `apps/pipeline/src/core/runner.ts` and pipeline steps.
- **Check:** "an output that cannot be stored is a failed attempt, not a
  stuck run" in `apps/pipeline/test/runner.test.ts`. Fixed in #177.

## L5 Check the design before picking a lower-level approach

- **Date:** 2026-11-21. **Status:** active.
- **What happened:** #175 gave the Database port raw SQL only, while
  `packages/db` already defined the schema in drizzle and ADR 0018 said
  drizzle would be used. The PR presented it as a design choice, not as a
  deviation. The owner had to ask.
- **Rule:** Before choosing an approach, check the ADRs, the schema and the
  contracts for what was already decided. When the plan differs, call it a
  deviation in the PR and ask before building on it.
- **Scope:** any design choice in a PR.
- **Evidence:** fixed in #175 (drizzle on the port, `drizzleOver`).

## L4 Check a result against the owner's principles, not only the pass list

- **Date:** 2026-11-21. **Status:** active.
- **What happened:** Spike 1 (#168) passed every listed criterion by running
  the Workers runtime locally through wrangler, and the first conclusion said
  "works". The owner rejected it: local mode must not depend on Cloudflare's
  toolchain, because running locally is the prerequisite.
- **Rule:** When reporting that something works, also check it against the
  principles the owner has stated (ADRs, invariants, recent decisions). A
  pass list is necessary, not sufficient.
- **Scope:** spikes, evaluations, "done" reports.
- **Evidence:** ADR 0018 supersedes 0004.

## L3 A check that cannot run here is not passed

- **Date:** 2026-11-21. **Status:** active.
- **What happened:** This sandbox has no package registry, so Biome and
  `bun install` could not run locally. Two PRs (#167, #175) went red in CI on
  formatting: export order, and an array of objects that Biome expands.
- **Rule:** Say in the PR which checks could not run locally, and do not
  report the work as done until CI has passed. Known Biome behaviour: type
  exports sort before value exports; an array of two or more multi-key
  objects is printed one element per line; names sort letter by letter
  ignoring case, but at the same letter uppercase comes first (`runSteps`
  before `runs`); a chain of three or more calls breaks one call per line
  when an argument is not simple (`now() + x`), even if it would fit; Biome
  also formats YAML under `.github` (exactly one trailing newline).
- **Scope:** formatting of any change, and any session where a check in
  `bun run check` cannot run. The sandbox that had no package registry is
  gone: development runs on the owner's machine (ADR 0016), where
  `bun install` works, so the rule now applies only when a check cannot run.
- **Check:** `bun run check` runs Biome locally before a PR; CI runs it
  again. Evidence: CI runs on #167, #175, #177 and #179.

## L2 Re-read the whole section after inserting into a list

- **Date:** 2026-11-21. **Status:** active.
- **What happened:** In #175 a new block was inserted into the architecture
  list in `CLAUDE.md` above its last item, which moved `apps/local` under
  the wrong heading.
- **Rule:** After editing a list or a table in a document, read the whole
  section again before committing.
- **Scope:** Markdown docs, especially `AGENTS.md` and ADRs.
- **Evidence:** fixed in #175.

## L1 A module and its package entry never import each other

- **Date:** 2026-11-21. **Status:** active.
- **What happened:** In #167, `packages/contracts/src/read.ts` imported from
  `index.ts` while `index.ts` re-exported `read.ts`. The ES module cycle
  would have read `LanguageSchema` before it was defined.
- **Rule:** A module that the package entry reaches at run time never
  imports the entry back. Shared definitions live in their own module that
  both sides import. Tests and `import type` may import the entry.
- **Scope:** `packages/*/src` and `apps/*/src`.
- **Check:** `selfImports` in `scripts/check-deps.ts` enforces it.
