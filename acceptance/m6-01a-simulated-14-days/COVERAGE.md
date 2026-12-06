# Coverage: m6-01a-simulated-14-days (#391)

## The entry point the work must provide

Every check runs one script from the root of the repository:

    bun scripts/simulate.ts [--data-dir <dir>] [--stop-after <step> --stop-slot <n>]

- It drives the pipeline's `tick()` on a fake clock, slot by slot at the run interval in settings (default 60 minutes), with fixture sources and the fake model, against a fresh local-mode content database: `<dir>/content.db`, the file `bun run local` makes and the local site reads.
- It simulates at least 14 days of contiguous slots. A 14-day review falls due only after day 14, so the run goes on past day 14 until a prediction has come due, the review step has proposed a verdict, and that verdict has been confirmed through the desk's verdict action (the code behind the desk's Verdicts tab, which writes the `desk_audit` row and the `verdict` change). The checks accept any length of at least 14 days.
- The simulated days end before the real time the script starts: the site reads on the real clock, and it shows only what has happened by then.
- `--stop-after <step> --stop-slot <n>`: it stops right after that step of the n-th simulated slot (0 is the first) has been recorded, and leaves that run unfinished, as a killed process would (its exit code is not checked). The same command again on the same folder, without the stop flags, resumes that run from `run_steps` and simulates the rest of the same period.
- Without `--data-dir` it works in a temporary folder (from `TMPDIR`) and removes it. It exits 0 when every slot has a finished run.

Checks run under Bun. Run by Node, a check runs itself again under Bun (`sim.mjs`).

## Sentences no check fully proves

- not verified: At least one topic becomes a wave and registers a prediction with its hash, in the same transaction. (Check 2 sees the rows: the prediction names the summary of the `wave_formed` event and was registered at its instant, in its run. A transaction leaves no trace in the rows, so it is not seen itself.)
- not verified: Nothing is fetched and no hosted model is called. (Check 5 points every proxy variable at a local listener and clears model keys; a request made with `fetch` would show. A raw socket that ignores the proxy variables would not.)
- not covered: Prove the 14-day behaviour quickly instead of waiting 14 real days.
- not covered: Drive the pipeline's `tick()` with a fake clock (time is already a parameter in the core) through 14 days of slots at the default interval, against a fresh local database, with recorded fixture sources and the fake model from M1. (The checks see the runs, slots and rows such a drive leaves; they do not see that `tick()` itself was called or that the model was the fake one.)
- not covered: The simulation runs in `bun test` (or one script) in under five minutes and leaves no file behind. — the `bun test` form: check 5 times the one script, not a test.
- not covered: None (#54 is not needed: this runs locally).
- not covered: Size: M (rough estimate). Owner: Can be implemented by Claude; the owner reviews and merges.
- not covered: Owner's decision (2026-12-06): the launch gate's "14 consecutive days on schedule" is verified by this simulation; the real 14-day observation on the official instance is deferred until after M6.
