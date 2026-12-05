# Coverage of m4-04-topic-correction

- not verified: Merge, split, rename, and reassign echoes. The checks call the desk's actions in process (`createDeskActions`, the object the site calls over the service binding), found by name and called as `harness.mjs` describes; no check reaches them through a Topics tab on the desk, and none runs on Cloudflare.
- not verified: Heights and states recompute correctly afterwards. Check 1 compares the stored points of the last run's slot and the topics' states with the compute step run again on a copy, after a merge, a split and a reassign; it does not look at a rename, at earlier slots, or at the next run.
- not verified: After a merge the surviving topic keeps the earlier formation date and the earlier prediction (#151). The fixtures form both waves in the same run, so check 3 moves one wave's formation, prediction and wave_formed event a day back in the database before the merge; it reads the result from the site's API, not from the rendered topic page.
- not verified: Actions are audited. Check 4 reads `topic_edits` and `desk_audit` back from the database; it does not see the desk's "Recent actions" list.
- not covered: `bun run check` passes.
- not covered: Rule changes are tested.
- not covered: No invariant in `CLAUDE.md` is broken.
