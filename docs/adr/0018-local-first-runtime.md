# 0018 Local-first runtime; Cloudflare is an adapter

Date: 2026-11-21. Status: accepted. Supersedes 0004.

## Decision

The product runs on Bun on its own. Cloudflare is one deployment adapter,
not the runtime local mode imitates.

- The pipeline and the site depend only on ports:

  | Port | Local (default) | Cloudflare adapter |
  | --- | --- | --- |
  | Database | `bun:sqlite` file | D1 |
  | Blobs | a directory | R2 |
  | Clock | `Date.now` | `Date.now` |
  | Run execution | step runner | the same step runner, called from the cron handler |
  | Mail, models | configured transports (0005, 0012) | same |

- Scheduling is not a port. The core exports `tick()`, and each adapter
  decides when to call it: an in-process timer locally, a cron trigger on
  Cloudflare.
- Both databases speak SQLite and share one schema and one set of migrations.
  The Database port is a small SQL interface (`all`, `values`, `first`,
  `run`, `batch`) that both adapters implement and pass the same
  conformance checks for. The core writes typed queries with drizzle on top
  of it, through drizzle's `sqlite-proxy` driver (`drizzleOver` in
  `@bd/db`). Native drizzle drivers are not used: D1 has no interactive
  transactions and bun-sqlite has no `batch`, so an atomic write is always a
  port `batch` of write statements.
- One run is a plain function over the ports. A step runner records each
  step's result in a `run_steps` table, keyed by slot and step, so a run that
  stops halfway resumes where it stopped. Cloudflare Workflows are not used:
  both modes run the same runner, so there is one main loop and no
  orchestration that behaves differently per platform.
- Local mode ships as one executable per OS built with `bun build --compile`
  (macOS, Linux, Windows), with migrations embedded. A user downloads one file
  and runs it; no clone, no `bun install`, no wrangler.
- Wrangler, miniflare and workerd are only needed to build and deploy the
  Cloudflare adapter. Nothing on the local path imports `cloudflare:*` or a
  Cloudflare type.
- The site runs locally on Bun's own HTTP server. A frontend framework is
  only used if it runs on Bun without the Workers runtime.

## Why

Spike 1 showed the Workers runtime runs locally through wrangler, offline
and on three OSes (`docs/spikes/m0.md`). It is still not adopted, because
it makes Cloudflare's toolchain a requirement of local mode:

- several hundred MB of tooling, with versions that follow Cloudflare;
- Workflows, D1 and R2 are emulated locally, so local mode can only be as good as
  the emulation;
- a one-command install would have to carry wrangler along.

Being able to run locally is the prerequisite. Deployment targets adapt to
it, not the other way round.

## Consequences

- `apps/pipeline` and `apps/web` are split into an app core (no
  `cloudflare:*` import) and thin entry points per adapter. A
  dependency-direction rule enforces it.
- The `RunWorkflow` class and the `workflows` binding are removed when the
  step runner lands.
- The `spike-local` CI job keeps running on three OSes; it switches from the
  wrangler launcher to the native executable when that exists.
- The `vinext` choice for the site is checked against "runs on Bun without
  the Workers runtime"; if it does not, the site uses a framework that does.
- Invariant 8 ("no cloud-only service on the required path") stays and is
  stricter in practice: the required path also has no cloud vendor's tooling.

## Amendment (2026-11-21, #177)

Run execution is the core's step runner (`apps/pipeline/src/core/runner.ts`),
not a port: both runtimes call the same code, so the `RunExecutor` port that
#175 added for the interim Workflow is removed. The ports are Database,
Blobs and Clock.


## Amendment (2026-11-21, #13)

Nothing needs Node. In CI, `check`, `cloudflare` and `spike-local` (Linux
and macOS) delete the runner's preinstalled Node from PATH, assert that
`node` is no longer found, and pass:
- `bun install`, the whole of `bun run check`, and the local spike;
- `bun x --bun wrangler deploy --dry-run` for both Workers, then the
  Miniflare smoke run.

`--bun` makes wrangler run on Bun rather than the `node` named in its
shebang. Without Node on the machine, Bun would stand in for it anyway, but
the flag keeps a runner's or developer's Node out of the way.

There is no Workers test pool to check: the adapter's tests run in workerd
through Miniflare (`scripts/cloudflare-smoke.ts`).

Not yet proven:
- `deploy.yml` and `preview.yml` keep `setup-node` until they first run
  with real credentials (#10, #11, #12); `claude-implement.yml` keeps it
  until it is switched on (#5).
- Node outside PATH (the runner's tool cache, and the Node 24 that
  GitHub's own actions run on) is not removed; nothing in this repository
  looks there.
- Windows `spike-local` still has the runner's Node. Its code path is the
  same one Linux and macOS prove without Node.

## Amendment (2026-12-09, #453)

A slot runs once, with one exception: an editor's explicit "Retry this
slot" on the desk. On 2026-12-08 four hourly runs in a row lost 11 of 17
fetch groups (#452), and each fix could only be checked by the next tick,
because the runner never starts a done or failed slot again and `scan` is
recorded done even when groups failed.

- The desk only marks the latest run (`runs.retried_at`, one conditional
  statement with its `desk_audit` row), through the pipeline over the `DESK`
  binding (ADR 0010) or in process locally; the site stays read-only. It is
  refused while a runner holds the run's lease or a retry of it is pending,
  and at most `deskSlotRetriesPerHour` are marked in any hour.
- The step runner runs it: `tick` runs a pending retry of the latest run
  before anything else, and starts no later slot while one holds the lease.
  Locally the desk starts a tick at once; on Cloudflare the next cron tick
  runs it, within the scheduled handler's limits, never in a request's
  `waitUntil` (it ends 30 seconds after the answer).
- The run's status does not change while it runs, so a done slot stays on
  the site. It keeps the `sources` step, fetches again only the groups the
  slot missed (`scan_results.ok = 0`) and adds what they return to the
  slot's raw responses, then runs every step after scan again. Each step
  already writes the same rows when run again for its slot; content stays
  append-only (invariant 4). A retry cut off midway resumes at a later tick
  from the step it stopped at, once its lease (`runLeaseMinutes`) lapses;
  until then no later slot starts. One that fails leaves a done run done,
  with the failed step recorded.
- `runs` counts the retries and keeps the latest one's time and editor
  (migration 0015); `desk_audit` keeps every one.

A tick still never starts a finished slot of its own accord. "Run now" and a
check-only scan, which #453 also suggested, are not built.
