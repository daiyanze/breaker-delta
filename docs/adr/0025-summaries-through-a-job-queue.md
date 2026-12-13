# 0025 Summaries from the owner's agent through a job queue

Date: 2026-12-08. Status: proposed (agent, #457); the owner accepts it by
merging. Amended by 0030 (2026-12-13): assign goes through the queue too.
Builds on 0005 (provider chains and the local bridge), 0018 (local-first
runtime), 0019 (Cloudflare Access on the production Workers) and 0023.
Depends on #448: for the summarize task this ADR replaces that PR's
amendment line "no monthly agent or coding subscription (a bridge over a
tunnel, OpenCode Go in a Container) for now", and it takes the idea of a
reserved base URL from `workers-ai://binding` there. If #448 is not merged
first, this ADR's first decision stands on its own. Issue #457.

## Goal

The hosted instance writes summaries with the owner's own agent, run on his
machine over his subscription, and not only with hosted APIs. A Worker
cannot start a process (0005), and the owner's machine should not take
connections from the internet. So the machine asks the pipeline for work
and sends the answers back.

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| The pipeline publishes model work through an API; a process on the owner's machine runs the agent and sends results back (pull, not a tunnel) | owner, 2026-12-08 (#457) |
| A job not answered within 30 minutes goes to the next provider | owner, 2026-12-08 (#457) |
| Summarize only; assign stays on the hosted chain | agent's proposal |
| Claude Code only, until another CLI's tool-less flags are checked | agent's proposal, from review |
| Everything else below | agent's proposal |

## Decision

1. **The queue sits in front of the chain, not in it.** A reserved base
   URL, `queue://local`, is accepted only as the first entry of
   `summarizeProviders`, once, and refused anywhere else (other positions,
   `assignProviders`, `reviewProviders`). It is in no default chain; the
   owner puts it first to turn the queue on. The summarize step handles it
   itself before it calls the chain, because a `@bd/judge` chain always
   falls through to its next provider and a pending job must not.
   `runModel` builds the chain from the remaining entries. The queue is
   "on" for a run when it is first in the chain and the runner has made a
   valid poll (decision 5) within `queueFallbackMinutes`. With the queue
   off and no remaining entries, the step is skipped as today.

2. **What the step does per selected wave**, when the queue is on, keyed by
   topic id and reason. A job's age is always computed from its creation
   time, so expiry needs no write to happen.

   | Job for this wave | The step |
   | --- | --- |
   | None | Creates one; the wave stays due, as after a failed call |
   | Pending, younger than `queueFallbackMinutes` | Leaves the wave due; does not call the chain |
   | Pending and older, or failed (the runner reported a failure) | Marks it expired and calls the chain this run |
   | Answered | Checks the answer itself (below); if it passes, uses it as the draft and marks the job used; if not, marks it rejected and calls the chain |

   With the queue off, the step creates no job. It still uses an answered
   job (the answer is ready), and expires a pending one and calls the
   chain. So a machine that is off or asleep delays nothing.

   **The step checks an answer before using it**: the strict summarize
   contract from `@bd/contracts`, and that every cited echo id is one the
   job offered (invariant 2). This is the same check the judge does on a
   hosted answer before it returns. The later `validate` step then treats
   the draft like any other, and its failures stay `discarded` rows as
   today.

   An answered job for a wave select did not pick this run (the budget,
   `summariesPerRun`) waits for the run that picks it. A job whose wave's
   reason has changed by then is expired and not used. An answer cites only
   the echoes the job offered; later updates go through the usual reasons.

   `queueFallbackMinutes` is a setting (invariant 9), default 30, between
   10 and 720. With hourly runs, an answer sent before the next run is used
   there, and a job still unanswered at the next run goes down the chain
   there. A summary from the queue is therefore one run later than a hosted
   one.

3. **Storage.** One row per job in the content database, table
   `model_jobs`: id, task, topic id, reason, slot of creation, prompt
   version, status (`pending`, `answered`, `failed`, `used`, `rejected`,
   `expired`), created and answered times, the reported model, and the slot
   it was used in. A partial unique index on topic id and task where the
   status is `pending` or `answered` keeps one open job per wave. Every
   status change is a conditional update (`WHERE status = 'pending' AND
   created_at > cutoff`, or `WHERE status = 'answered'`), and only the
   writer whose update changed a row goes on, so a POST and a run racing on
   one job cannot both win.
   The request and the answer are blobs under `raw/<slot>/jobs/<id>/`,
   using the job's creation slot, so the existing raw retention
   (`rawRetentionDays`, `retention.ts`) removes them with no new code. They
   are never in a database row or in `run_steps` (invariant 6). A job whose
   blobs retention has removed counts as expired.
   A step retried or resumed in the slot that used a job reads that job's
   answer again and rewrites the draft, as a retried step asks a hosted
   model again today.
   D1 writes per summarized wave: one insert and at most two updates, each
   also writing the index entries. The runner's last valid poll is a blob
   (`jobs/last-poll`), not a row, since it is written every minute. The
   migration only adds the table and the index.

4. **The API is on the pipeline**, the only writer (invariant 7), behind a
   new bearer secret `BD_JOBS_TOKEN`, checked with `bearerMatches`. With no
   token set, or a wrong one, the routes do not exist (404), as with
   `/__report`. On production the Worker's `workers.dev` URL is also behind
   Cloudflare Access (0019), so the runner also sends an Access service
   token.
   - `GET /__jobs?prompt=<version>`: the pending, unexpired jobs of that
     prompt version, each with its id, task, prompt version and request
     (what the summarize step would send the model: the topic name, its
     echoes' ids, titles, excerpts and read pages, the languages, `first`).
     The poll is recorded as valid only when the version is the pipeline's
     current one, so a runner on an old checkout does not keep the queue
     on.
   - `POST /__jobs/<id>`: either `{ answer, model }` or `{ failed: <code> }`
     (`timeout`, `cli-exit`, `invalid` after the retry). At most 64 KB.
     The answer blob is written first, then the conditional update to
     `answered` (or to `failed`); a job no longer pending or past its age
     answers 409. Nothing in it is trusted until the step checks it.

5. **The runner** is `bun run jobs` in `apps/local`. It is plain code, not
   an agent session. Every minute it asks for jobs of its own prompt
   version and handles them one at a time: it runs `@bd/judge`'s summarize
   with one provider, the bridge, in process, with the bridge's timeout, an
   empty folder per call and its tool-less command (0005). So the prompt,
   the check and the one retry are the same code as on Cloudflare. It posts
   the answer, or a failure code. It logs job ids and outcomes only, keeps
   fetched text in memory, and writes nothing into the repository checkout
   (invariant 6).
   - **Claude Code only for now.** The runner refuses any
     `BD_BRIDGE_COMMAND` that is not a `claude` command passing the
     bridge's `toollessProblem` check. The launcher only warns for other
     CLIs, which is acceptable when the owner watches a local run but not
     for unattended runs on fetched text. Codex is added when its tool-less
     flags are checked the same way.
   - It reads `BD_JOBS_URL`, `BD_JOBS_TOKEN`, `BD_JOBS_ACCESS_ID`,
     `BD_JOBS_ACCESS_SECRET` and `BD_BRIDGE_COMMAND`. Being `BD_` names,
     the bridge never passes them to the agent (`APP_SECRETS`).

6. **What is recorded and shown.** A summary from the queue has as its
   `writer` the settings entry's `name` (the owner's choice, for example
   `local-agent`), never a value from the runner, since the writer is shown
   on the public ledger page. The model the runner reports is kept only if
   it matches `^[A-Za-z0-9._:/-]{1,64}$`, otherwise it is recorded as
   `unknown`. The summary records the job's prompt version (0005). The
   pipeline writes one `model_calls` row per job that ends answered, failed
   or expired, under that entry's name, so the usage report tells queue
   work from hosted work and shows the misses.

7. **Alerts.** `/__report` (and the alert mail, #84) shows an alert when
   the queue is first in the chain and there has been no valid poll for
   more than `queueFallbackMinutes`, and when more than half of the jobs of
   the last day ended failed, rejected or expired.

8. **Local mode** is unchanged: there the bridge is a provider of its own.
   The queue runs in local mode too, from the same core, which is how it
   is verified (with the fake bridge command, no Access token).

## Before the owner turns it on

- Check that Anthropic's terms allow a personal Claude subscription to
  write content for a public service automatically, as 0005 asks for any
  personal tier. The agent has not checked this.
- Create a Cloudflare Access service token for the runner and allow it on
  `bd-pipeline`'s Access application.
- Set `BD_JOBS_TOKEN` as a `bd-pipeline` secret, and set it with the Access
  token on the machine, in the environment the runner starts with. Never
  in the repository folder (`keys.env` included) or in a coding agent's
  environment: whoever holds it can read the fetched pages and post
  answers.
- Put `queue://local` first in `summarizeProviders` (the desk, #451, or a
  settings write).

## Consequences

- Fetched text leaves Cloudflare for the owner's machine, over HTTPS and
  only to a holder of both tokens. That text is from public pages.
- `BD_JOBS_TOKEN` reads fetched text and can post answers. Answers still
  pass the step's check (schema, offered echo ids only, invariants 1 and
  2), but their text would be published. Rotating the token stops it.
- The pipeline learns nothing about the agent beyond an answer and a model
  name it checks.
- While a wave waits for its job, the enrich step may read its pages again
  in the next run. Accepted: it happens once per wave, one run.
- Assign is not affected and keeps its hosted chain.

## Shapes considered

- **A tunnel to the bridge** (cloudflared, the bridge as an ordinary
  provider). Less code, but the machine takes inbound connections, the
  cron waits on each agent call, and the bridge would need its own
  authentication. The owner chose pull.
- **The queue as an ordinary provider in the judge chain.** The chain would
  fall through past a pending job, and a chain holding only the queue would
  be skipped. Handled before the chain instead (decision 1).
- **Run the whole pipeline locally and copy the result to D1.** Two
  writers; breaks invariant 7.
- **Assign through the queue too.** Assign runs every run, and its echoes
  would wait without topics while a job is pending. Left on the hosted
  chain.
- **Codex from the start.** The bridge cannot check its tool-less flags
  yet; added when it can.
- **The runner's provider name as the writer.** It would put text from
  outside the pipeline on the public ledger page.
- **An answer starts a run** (the POST calls `tick`). Summaries would
  appear minutes after the answer instead of a run later. Left out; the
  runner can call `/__tick` with `PROBE_TOKEN` later if wanted.
- **Request and answer bodies in D1.** More rows written (#449), and
  fetched text in rows.
