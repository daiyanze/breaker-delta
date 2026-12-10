# Start local mode and get a first run

**What it is.** A user runs `bun run local` (or the downloaded executable)
with no cloud account. One process starts the pipeline and the site, creates
the database, and runs the current slot straight away: every step, from sources
to retention (#40, #325).

**How to reach it.** `bun scripts/verify-local.ts up` starts it the same way,
with its own data folder and free ports. It always sets `BD_SOURCES=fixtures`,
`MODEL_DRIVER=fake` and `BD_SETUP=skip` (run at once instead of waiting for
the desk's first-run setup, which counts as finished, #153; `desk-setup.md` drives that), so the run scans each group's recorded fixture
(embedded in the build, so the executable scans the same ones), calls no
provider and fetches nothing real. By hand:
`BD_SETUP=skip BD_SOURCES=fixtures MODEL_DRIVER=fake bun run local`.

**Correct looks like:**

- `up` reports `"ready": true` with a pipeline URL and a site URL.
- The site shows the run (#327): after the first tick, `get /` is 200 and
  its saved file has no "2.0 scaffold" and no fixture note; `get` prints
  no page of such an instance (invariant 6). Before the pipeline has made
  `content.db` the site serves the placeholder and makes no file; on the
  migrated file before the run ends, the fresh page ("No waves yet.").
- `doctor` reports `ok`, including `database: true` (migrations ran).
- The pipeline's `/health` returns `ok: true` and a `lastRun` whose status
  is `done` once the first tick ends.
- The `runs` table has one row for the current slot, status `done`, and
  `run_steps` has 15 rows for it (sources, scan, ingest, assign, compute,
  publish-board, changes, select, enrich, summarize, validate, commit,
  review, publish, retention), all `done`. Both publish steps purge the
  site's page cache (#70): the site's log has two `[site] purge` lines.
- The sources step (#325) wrote the source list: `source_groups` has the 20
  groups of `LAUNCH_GROUPS` (layer 1 or 2, `enabled` 1), `source_facts` 20
  rows with `delisted_at` null, `source_texts` 60 (three languages each) and
  `source_members` one row per member of a bundle group. Its output in
  `run_steps` is `listed` 20 and the 20 ids under `written`; a second run's
  is `written` empty.
- Enrich (#45) tries the selected waves' pages. The fixture `fetch`
  answers echo URLs with 404, so every page fails: its output has `read`
  empty and `fetched` equal to `failed`, and every summary has
  `source_text_read = 0`. That is the "fetch failed" path, offline.
- The database holds echoes, topics, wave points and events. On the
  recorded fixtures with the fake model: 70 echoes, 57 topics, 57 wave
  points (2 `up`), 2 `wave_formed` events, 2 published summaries. Counts
  move when fixtures are re-recorded; zero in any of the four is a failure.
- Each summary names where it came from: `writer`, `model` (`fake` and
  `fake` with the fake model) and `prompt_version` (null until a prompt
  ships with a version). `model_calls` has one `ok` row per model answer,
  `assign` and `summarize` (4 and 2 on the recorded fixtures), with no
  token counts from the fake (#48).

**Check it** (ids, counts and statuses only: never select titles, bodies or
URLs):

```sh
bun scripts/verify-local.ts up
bun scripts/verify-local.ts doctor
bun scripts/verify-local.ts get /health --pipeline
bun scripts/verify-local.ts get /
bun scripts/verify-local.ts sql "SELECT slot, status, started_at, finished_at FROM runs"
bun scripts/verify-local.ts sql "SELECT step, status, attempts FROM run_steps ORDER BY rowid"
bun scripts/verify-local.ts sql "SELECT (SELECT COUNT(*) FROM source_groups) AS g, (SELECT COUNT(*) FROM source_facts WHERE delisted_at IS NULL) AS f, (SELECT COUNT(*) FROM source_texts) AS t, (SELECT COUNT(*) FROM run_steps) AS s"
bun scripts/verify-local.ts sql "SELECT (SELECT COUNT(*) FROM echoes) AS echoes, (SELECT COUNT(*) FROM topics) AS topics, (SELECT COUNT(*) FROM wave_points) AS wave_points, (SELECT COUNT(*) FROM events) AS events"
bun scripts/verify-local.ts sql "SELECT type, COUNT(*) AS n FROM events GROUP BY type"
bun scripts/verify-local.ts sql "SELECT output FROM run_steps WHERE step = 'enrich'"
bun scripts/verify-local.ts sql "SELECT status, source_text_read, COUNT(*) AS n FROM summaries GROUP BY 1, 2"
bun scripts/verify-local.ts sql "SELECT status, writer, model, prompt_version, COUNT(*) AS n FROM summaries GROUP BY 1, 2, 3, 4"
bun scripts/verify-local.ts sql "SELECT substr(slot, 1, 8) AS day, task, provider, outcome, fallback, COUNT(*) AS calls FROM model_calls GROUP BY 1, 2, 3, 4, 5"
bun scripts/verify-local.ts down
```

**Edges.** A restart keeps the data; `spike-local.ts` checks that. A slot is
`runIntervalMinutes` long (a setting, default 60), so a first run near the top of the
hour may be followed by a second slot soon after. With no `MODEL_DRIVER`
(the default for `bun run local`) the run uses the provider chains from
settings; both are empty by default, so assign and summarize are skipped
and the run still ends `done`: echoes, but no topics, wave points or events.
