# Coverage: launch-gate (#96)

The criterion is read with the issue's updates of 2026-12-06: the gate is
four conditions, and the first two are verified by the simulated 14-day run
(`scripts/simulate.ts`, #391). One check per gate condition; each requires
the condition to hold and to be recorded as met in the gate record,
`docs/launch/gate.md` (one entry per condition: a table row, list item,
paragraph, or a heading naming it, with "met" and its counts). Checks 1, 2
and 4 run the simulation in a temporary folder; 2 and 4 start the real local
site over its database. Pictures of `/record`, `/` and `/about` go to
`$ONUS_PICTURES`.

- not verified: local mode on three platforms (#92). (Check 3 reads the quickstart workflow's three runners and the pass recorded in `docs/spikes/m5-platforms.md`; the CI run on GitHub-hosted Linux, macOS and Windows runners cannot be run without network.)
- not verified: front page and About page approved (#66). (Check 4 sees both pages served and saves pictures, and requires the record to cite #66 or #400; the owner's approval itself is a person's act no check can see.)
- not verified: 14 consecutive days on schedule; confirmed verdicts on the track record. (Checks 1 and 2 prove them on the simulated run, as the owner decided; the real instance's 14 days are M7-01, #392, after M6.)
- not covered: drills done; subscription working; export healthy. (Deferred by the owner past M6, #88, #81, #85; no longer gate conditions. No check requires the record to mention them.)
- not covered: The UI calls the front page the landing page: "There is no separate landing page in the UI design (#66)." (No separate check; check 4 reads `/`.)
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken
