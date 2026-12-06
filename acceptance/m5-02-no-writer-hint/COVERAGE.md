# Coverage of m5-02-no-writer-hint

- not covered: Four steps, as designed in #153: who may open the desk, who writes the summaries, which sources to read, run the first scan. (The owner moved the four-step setup UI to #153.)
- not covered: Output languages keep the default and are changed in Settings.
- not verified: It works with no model configured: the board shows without summaries, with a hint. Per the owner's decision, "no model" means no summary writer: assign still has a model (the fake driver from `@bd/judge`, in process), since waves cannot form without one. Checks 1 and 2 find the hint as the text that shows only when no writer exists; they do not judge its wording or how it looks against board 17 (the pictures saved in `$ONUS_PICTURES` are for that). The pipeline run is local mode's core in process with an injected step list, not Cloudflare.
- not verified: Read instead whether the last finished run's summarize step had a model (its `run_steps.output` has `skipped: true` when it did not), falling back to the settings before the first run. Checks 1 and 3 make "settings name a chain, the run skipped summarize" by giving the run no summarize model directly, because on this base a named chain with no key is not skipped (#393 is not merged); they do not run the shipped default chains.
- not covered: The four-step setup UI itself is #153 (UI-50), which is waiting on #373 and #375.
- not covered: Option 2 can be raised later as its own issue.
- not covered: `bun run check` passes.
- not covered: Rule changes are tested.
- not covered: No invariant in `CLAUDE.md` is broken.
