# 0025 Summaries from the owner's agent through a job queue

Date: 2026-12-08. Status: proposed (agent, #457); the owner accepts it by
merging.
Builds on 0005 (provider chains and the local bridge), 0018 (local-first
runtime) and 0023 with its amendment of 2026-12-07 (#447, the hosted
chains). For the summarize task it replaces that amendment's owner line
"no monthly agent or coding subscription (a bridge over a tunnel, OpenCode
Go in a Container) for now". Issue #457.

## Goal

The hosted instance writes summaries with the owner's own agent (Claude
Code or Codex, over his subscription), run on his machine, and not only
with hosted APIs. A Worker cannot start a process (0005), and the owner's
machine should not take connections from the internet. So the machine asks
the pipeline for work and sends the answers back.

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| The pipeline publishes model work through an API; a process on the owner's machine runs the agent and sends results back (pull, not a tunnel) | owner, 2026-12-08 (#457) |
| A job not answered within 30 minutes goes to the next provider | owner, 2026-12-08 (#457) |
| Summarize only; assign stays on the hosted chain | agent's proposal |
| Everything else below | agent's proposal |

## Decision

1. **The queue is a provider.** A reserved base URL, `queue://local`, like
   `workers-ai://binding` (#447). The settings schema accepts it in
   `summarizeProviders` only and refuses it in `assignProviders` and
   `reviewProviders`. It is in no default chain. The owner puts it first
   in the summarize chain to turn the queue on.

2. **What the summarize step does when the chain reaches the queue**, per
   selected wave (topic id and reason):

   | Job for this wave | The step |
   | --- | --- |
   | None | Creates one; the wave stays due, as after a failed call |
   | Pending, younger than `queueFallbackMinutes` | Leaves the wave due; does not go down the chain |
   | Pending, older | Marks the job expired (a late answer is refused) and goes down the chain this run |
   | Answered | Validates the answer as any model answer (`validate.ts`, against the echo ids the job offered), uses it as the draft, marks the job used. An invalid answer is dropped and the step goes down the chain |

   The queue is skipped, and no job is created, when the runner has not
   polled within `queueFallbackMinutes`. So a machine that is off or asleep
   delays nothing: the waves go to the hosted providers as today.

   `queueFallbackMinutes` is a setting (invariant 9), default 30. With
   hourly runs, an answer sent before the next run is used by that run,
   and a job still unanswered at the next run goes down the chain there. A
   summary from the queue is therefore one run later than a hosted one.

   An answer cites only the echoes the job offered. If the wave gained
   echoes in the meantime, the summary covers the evidence at the time the
   job was made; later updates go through the usual reasons.

3. **Storage.** One row per job in the content database, table
   `model_jobs`: id, task, topic id, reason, slot, prompt version, status
   (`pending`, `answered`, `used`, `expired`), created and answered times,
   and the provider and model the runner reported. The request and the
   answer are blobs under `jobs/<id>/` (R2 on Cloudflare, files locally),
   never in a database row or in `run_steps` (invariant 6), which also
   keeps D1 writes down (#449): one insert and at most two updates per
   summarized wave. Retention removes the blobs with the raw responses
   (`rawRetentionDays`). The runner's last poll time is a blob too
   (`jobs/last-poll`), not a row, since it is written every minute. The
   migration only adds the table.

4. **The API is on the pipeline**, the only writer (invariant 7), behind a
   new bearer secret `JOBS_TOKEN` checked with `bearerMatches`. With no
   token set, or a wrong one, the routes do not exist (404), as with
   `/__report`.
   - `GET /__jobs`: the pending, unexpired jobs, each with its id, task,
     prompt version and request (what the summarize step would send the
     model: the topic name, its echoes' ids, titles, excerpts and read
     pages, the languages, `first`). Records the poll time.
   - `POST /__jobs/<id>`: `{ answer, provider, model }`, with a size cap.
     Accepted only while the job is pending and unexpired; the answer is
     stored as a blob and the job marked answered. It is validated when
     used, never trusted on arrival.

5. **The runner** is `bun run jobs` in `apps/local`, plain code and not an
   agent session. Every minute it asks for jobs. For each job it checks
   the prompt version against its own (a job from another version is left
   to expire, so an outdated checkout never answers), then runs
   `@bd/judge`'s summarize with one provider: the bridge, in process, with
   its tool-less command and an empty folder per call (0005). So the
   prompt, the validation and the one retry are the same code as on
   Cloudflare. It posts the answer. It logs job ids and outcomes only,
   keeps fetched text in memory, and writes nothing into the repository
   checkout (invariant 6). It reads `BD_JOBS_URL`, `JOBS_TOKEN` and
   `BD_BRIDGE_COMMAND`.

6. **Records.** A summary from the queue records the provider and model
   the runner reported and the job's prompt version (0005). The pipeline
   writes one `model_calls` row per answer it uses, under that provider,
   so the usage report tells local answers from hosted ones.

7. **Local mode** is unchanged: there the bridge is a provider of its own.
   The queue runs in local mode too, from the same core, which is how it
   is verified.

## Before the owner turns it on

- Check that Anthropic's and OpenAI's terms allow a personal subscription
  to write content for a public service automatically, as 0005 asks for
  any personal tier. The agent has not checked this.
- Set `JOBS_TOKEN` as a `bd-pipeline` secret and on the machine.
- Put `queue://local` first in `summarizeProviders` (the desk, #451, or a
  settings write).

## Consequences

- Fetched text leaves Cloudflare for the owner's machine, over HTTPS and
  only to a holder of `JOBS_TOKEN`. That text is public pages already.
- `JOBS_TOKEN` is a new secret to guard: whoever holds it can post
  answers. They still pass validation (schema, offered echo ids only,
  invariants 1 and 2), but their text would be published. Rotating the
  token stops it.
- The pipeline learns nothing about the agent: it sees an answer, a
  provider name and a model name.
- Assign is not affected and keeps its hosted chain.

## Shapes considered

- **A tunnel to the bridge** (cloudflared, the bridge as an ordinary
  provider). Less code, but the machine takes inbound connections, the
  cron waits on each agent call, and the bridge would need its own
  authentication. The owner chose pull.
- **Run the whole pipeline locally and copy the result to D1.** Two
  writers; breaks invariant 7.
- **Assign through the queue too.** Assign runs every run, and its echoes
  would wait without topics while a job is pending. Left on the hosted
  chain; the same provider can be allowed there later.
- **An answer starts a run** (the POST calls `tick`). Summaries would
  appear minutes after the answer instead of a run later. Left out; the
  runner can call `/__tick` with `PROBE_TOKEN` later if wanted.
- **Request and answer bodies in D1.** More rows written (#449), and
  fetched text in rows.
