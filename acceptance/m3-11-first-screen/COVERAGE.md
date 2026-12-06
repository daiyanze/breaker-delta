# Coverage: m3-11-first-screen

Sentences of REQUEST.md that no check proves, or whose check cannot see the real thing.

- not covered: The UI design has no separate landing page. `/` is the English front page (#116 to #124), which is what a first-time visitor sees; the explanation of echoes, waves and the 14-day review is on the About page (#132). (Background; check 2 opens `/` as the English front page.)
- not covered: This issue is the owner's sign-off on that copy.
- not covered: The About page copy and the front page's section intros are approved by the owner. (An owner's approval is given in the review of the PR; no check can see it offline.)
- not verified: A first-time visitor can tell what this is from the first screen of the front page without scrolling. If not, add one line to the masthead (#110). (Check 2 stands in for a person: it requires a sentence-length line of plain text in the masthead, drawn on the first screen at 375x812 and 1280x800, the same in every fixture set and language front page. Whether the line actually tells a newcomer what the site is, is judged by sight from the pictures in $ONUS_PICTURES. Headless Chromium over the fixtures only.)
- not covered: Depends on M3-05. (Ordering of work.)
- not covered: `bun run check` passes; Rule changes are tested; No invariant in `CLAUDE.md` is broken. (Definition of done, checked by CI and review.)
- not covered: Size: M (rough estimate). Owner: Owner decides or operates; Claude can do the implementation part. (Planning note.)
- not covered: Changed from a separate English landing page, which the design document placed at `/`, to match the UI design. Confirmed by the owner on 2026-11-21. (History.)
- not verified: Relabelled `owner:agent-ok` and moved back to M3 (2026-12-06): the agent checks the first screen at 375 px and desktop, adds the masthead line if a first-time visitor cannot tell what this is, and puts the About copy and section intros in one PR. (Check 2 covers the first screen at 375 px and 1280 px; that the About copy and section intros land in the same PR is not checked.)
- not covered: The owner's approval of the copy is the review of that PR. #100 (M6-05) depends on this.
