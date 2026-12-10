# RecordHero

## Purpose

The track record's header (#130): the page's heading and what it means,
beside the overall score. Used on `/record`. Not an island.

## Design

- `design/boards/Record2.dc.html` (board 06, before any verdict),
  `design/boards/Record2Done.dc.html` (07) and
  `design/boards/Record2Mobile.dc.html` (08): the heading and note on the
  left, the score on the right; stacked when both do not fit.
- `design/system/components/PageHero/README.md` for the heading and the
  note: `PAGE_HERO` in `src/tokens/supplement.ts`.
- Tokens: `ink`, `ink-2`, `space-2`, `space-4` to `space-8`, the
  `wave-number` style's weight, line and tracking for the score, the
  `headline-lead` style's weight and tracking for the sentence in its
  place. From `src/tokens/supplement.ts`: `RECORD` (the score's, the
  sentence's and the columns' sizes) and `CJK` (Chinese and Japanese
  headings).
- Departures from the boards, where the design system says otherwise: the
  score is `ink`, not `red` (`design/system/README.md`: `red` means a wave
  formed today and the lead's height); the phone heading is 52px, not 54px
  (PageHero README). The PageHero README puts the note at the heading's
  right and has no score; here the score takes that place, as on the boards.

## Props

- `title`, `note`: the page's heading and its note, finished text.
- `score`: the score as finished text ("71%") and what it is a share of;
  left out while there is no rate.
- `none`: the sentence in the score's place ("No verdicts yet.").
- `detail`: the small print under either.

## States

- `default`: board 07, with verdicts.
- `none`: board 06, before any verdict.
- `long`: a long heading, note, label and detail, and a three-digit score.
- `zh`, `ja`: each language's own text (zh with a score, ja without).

## Do not

- Pass a score of "0%" for "no verdict yet": leave `score` out.
- Use it for another page's header: the list pages' header, with its
  filters, is the design system's PageHero (#133).
