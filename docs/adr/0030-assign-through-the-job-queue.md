# 0030 Assign through the job queue too

Date: 2026-12-13. Status: proposed (agent, #603); the owner accepts it by
merging.
Builds on 0005 (provider chains and the local bridge) and 0025 (summaries
through a job queue). Issue #603.

## Goal

A hosted instance whose owner runs `bun run jobs` needs no LLM API for
either model task. 0025 put summarize on the owner's agent and kept assign
on the hosted chain; this ADR puts assign on the same queue.

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| Assign also runs on the owner's agent through the queue; this replaces 0025's "Summarize only; assign stays on the hosted chain" | owner, 2026-12-12 (#603) |
| A launchd agent starts `bun run jobs` on the owner's Mac | owner, 2026-12-12 (#603) |
| Everything else below | agent's proposal |

## Decision

1. **Settings.** `queue://local` is also allowed as the first entry of
   `assignProviders`, once, with no key, under the same rule as for
   `summarizeProviders` (`queueFirstOnly` in `@bd/contracts`). It is still
   refused in `reviewProviders` and anywhere but first. It is in no default
   chain. `queueFallbackMinutes` applies to both tasks. Resetting the desk
   to the default chains keeps a leading queue in either chain.

2. **The step.** With the queue first in `assignProviders`, the assign step
   goes through the open jobs before anything else, oldest first:

   | Job | The step |
   | --- | --- |
   | Answered | Checks the answer with `validateAssignments`, as for a chain's answer, against the job's echoes still without a topic and its offered topics that still exist, unmerged and not imported. Nothing valid: `rejected`. Otherwise `used`, and the placements are written the same way as a chain's (`UPDATE ... WHERE topic_id IS NULL`, so an echo placed meanwhile never moves) |
   | Pending, in time, the queue on, the same prompt version | Its echoes wait: neither the chain nor a new job takes them |
   | Pending and too old, the queue off, another prompt version, or failed | `expired`; its echoes go down the rest of the chain in this run |
   | Its request blob gone (retention) | `expired` |

   Then, with the queue on, the echoes left are packed into jobs of
   `assignBatchSize`, each with the shortlist the chain would get, and no
   model is called. With it off they go down the chain as without a queue.
   The step's output adds `jobs`, `queued` and `answeredJobs` (counts).

   The queue is on for assign when the runner's last valid poll, within
   `queueFallbackMinutes`, asked for this checkout's assign prompt version.
   A runner that answers summarize only never turns it on.

3. **Storage.** A new table, `assign_jobs` (migration 0018): id (`a` and 24
   hex digits), created slot, prompt version, status, created and answered
   times, reported model, answer id and used slot. The same statuses and
   conditional updates as `model_jobs`. Not a wider `model_jobs`: its CHECK
   on `task` names `summarize` only, and SQLite cannot widen a CHECK
   without copying the table, while migrations only add.
   No per-echo rows: which echoes a job holds is in its request blob,
   `raw/<slot>/jobs/<id>/request.json`, and the step reads the requests of
   the few open jobs. So D1 writes stay at one insert and at most two
   updates per job.

4. **The API.** Same routes and token as 0025. A runner that answers assign
   adds `&assign=<assign prompt version>` to `GET /__jobs`. The poll then
   records that version as well (`assignPromptVersion` in the last-poll
   blob) and returns pending assign jobs of it, with the summarize jobs,
   oldest first, at most `JOBS_PER_POLL` in all. `POST /__jobs/<id>` picks
   the table by the id's first letter.

5. **The runner.** `bun run jobs` asks for both and answers an assign job
   with `@bd/judge`'s assign over the bridge: one provider, the same
   tool-less `claude` command, the same check and retry as on Cloudflare.
   It logs ids and outcomes only.

6. **Records and alerts.** One `model_calls` row (task `assign`) per job
   that ends, under the settings entry's name. `queue-silent` is raised per
   task whose chain starts with the queue, naming that task's prompt
   version; `queue-misses` counts the ended jobs of both tables.

7. **launchd.** `apps/local/launchd/` holds a LaunchAgent template and an
   install script. The agent runs at login and is kept alive. It sources
   `~/.config/bd/jobs.env` (outside the repository, chmod 600), then runs
   `bun run jobs` from the checkout, logging to
   `~/Library/Logs/bd-jobs.log`. launchd sets no `CLAUDECODE`, so the
   runner's refusal to start inside a coding agent still holds.

## Consequences

- With the queue on, a new echo gets its topic one run later than from a
  hosted model (an hour at hourly runs), so a wave forms one run later.
  0025 named this as the reason to leave assign out; the owner accepted it.
  Summaries from the queue are already one run later.
- A machine that is off or asleep delays echoes by at most
  `queueFallbackMinutes` past the poll that stopped, then the chain takes
  them, as for summaries.
- More fetched text (titles and excerpts) reaches the owner's machine, to
  the holder of the same two tokens, as 0025 already allows.

## Shapes considered

- **Widen `model_jobs`** to take assign. The CHECK on `task` blocks an
  adding migration; a copy of the table is a two-release change (0014).
- **One row per echo in a job** (a join table). Lets SQL find the taken
  echoes, at one more write per echo. The request blob already holds them,
  and open jobs are few.
- **The runner starts a run after answering** (`/__tick`), so placements
  are not a run late. Needs `PROBE_TOKEN` on the machine; left for later.
