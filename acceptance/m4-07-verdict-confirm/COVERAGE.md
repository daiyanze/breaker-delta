# Coverage: m4-07-verdict-confirm (#80)

Both checks run `bun run local` (fixture sources, the fake model driver) with the site reading the content database. The proposed verdict is not made by the review run (M4-06): local mode runs on the real clock, so no test comes due in a check. After the first run, the helper (`verdicts.mjs`) moves the first test's due date an hour into the past and inserts the row the review run would write: a proposed "hit" with no editor. The desk's controls are found by crawling `/admin` for POST forms that act on that verdict or its test (a field carries the id, or the form's action names it). The confirm control is the one whose button, or form, says "confirm". The control that rules differently is a form with an outcome choice offering `miss` and a reason field. Pages are read with a query string, so the site's page cache (#70) is skipped.

- not covered: Confirm or overrule each verdict; overruling needs a reason. (Check 2 refuses a revision of a confirmed verdict that has no reason. Overruling a proposed verdict before it is confirmed is not checked, and neither is a queue holding more than one verdict.)
- not verified: Until confirmed the track record shows it as under review. (Check 1 seeds the proposed verdict itself. It does not see one written by the review run, and it reads the track record with the page cache skipped, so it does not prove that a cached page is refreshed after the confirmation.)
- not verified: the original stays visible, struck through, and the stamp reads "revised" (#131, #151). (Check 2 reads the HTML: a stamp is an element whose class is `Stamp` and whose text contains "revised", and the strike is `<s>`, `<del>` or `<strike>` around the original outcome or reason, in English only. It saves pictures to `$ONUS_PICTURES` for a person to judge how it looks.)
- not covered: The UI design has a "revised" stamp, so a verdict can be revised after confirmation.
- not covered: Written here as a new record so the append-only rule holds. Confirmed by the owner on 2026-11-21.
- not covered: Depends on M4-01, M4-06
- not covered: Acceptance criteria met
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken
- not covered: Size: M (rough estimate). Owner: Can be implemented by Claude; the owner reviews and merges.
