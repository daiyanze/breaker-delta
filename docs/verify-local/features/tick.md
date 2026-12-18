# Run the current slot again

**What it is.** The scheduler (a timer locally, cron on Cloudflare) calls the
pipeline's tick. A tick runs the current slot unless that slot already
finished or another runner holds its lease. A run that stopped halfway
resumes after its last finished step (`run_steps`).

**How to reach it.** `bun scripts/verify-local.ts tick` calls `/__tick` with
the instance's token, which is what the scheduled handler does.

**Correct looks like:**

- In a slot that already ran: `{"slot": "...", "started": false, "reason":
  "slot already ran"}`, and still one `runs` row for that slot.
- In a new slot: `"started": true, "status": "done"`, and a new `runs` row.
- Once steps exist (M1), each finished step has a `run_steps` row with
  status `done`; a failed step has status `failed` and an `error`.
- The compute step also runs radar's event model in shadow (ADR 0038):
  `event_points` has a row for every topic in the slot the first time
  radar sees it, and later only for a topic whose state, participants or
  peak heat moved; `topics.event_state` holds one of `echo`, `resonance`,
  `wave`, `ebb`, `closed`. With `waveAlgorithm` `v2` (the default) nothing
  a reader sees changes: `wave_points` stays v2's.
- Running the same slot again (a retry from the desk, `desk-retry.md`)
  leaves `event_points` and `wave_points` exactly as they were.

**Check it:**

```sh
bun scripts/verify-local.ts up
bun scripts/verify-local.ts tick
bun scripts/verify-local.ts sql "SELECT slot, status FROM runs"
bun scripts/verify-local.ts sql "SELECT slot, step, status, attempts FROM run_steps"
bun scripts/verify-local.ts sql "SELECT event_state, COUNT(*) n FROM topics GROUP BY event_state"
bun scripts/verify-local.ts sql "SELECT slot, state, COUNT(*) n FROM event_points GROUP BY slot, state"
bun scripts/verify-local.ts down
```

**Edges.** Without the token `/__tick` answers 404, by design. Resuming a
half-finished run needs a step that fails first; the runner's tests cover
that until M1 adds real steps.
