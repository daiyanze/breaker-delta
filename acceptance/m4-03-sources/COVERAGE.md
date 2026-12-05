# Coverage of m4-03-sources

- not covered: Enable or disable each fetch group and set its minimum interval. Check 1 switches a group off in the stored value (`source_groups.enabled`) and sees the run honour it; no check sets a group's minimum interval, or turns a switch through a screen.
- not verified: A disabled group is not fetched on the next run. Check 1 writes the switch straight into `source_groups.enabled`, the column the sources page already reads as "off"; it does not reach it through the Settings tab or first-run setup, and it runs the pipeline core in process (local adapter's fixtures and migrations), not on Cloudflare.
- not covered: The switches live in the Settings tab (#140) and in first-run setup (#153).
- not covered: A screen for adding or editing a source group has no design yet and is on the post-launch roadmap.
- not covered: `bun run check` passes.
- not covered: Rule changes are tested.
- not covered: No invariant in `CLAUDE.md` is broken.
