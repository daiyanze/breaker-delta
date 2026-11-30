# VerdictSteps

## Purpose

The track record's "How a verdict is made" (#130): the steps from the due
date to a confirmed verdict, in order, in a `Band` with the section's one
illustration. Used on `/record`. Not an island.

## Design

- `design/boards/Record2.dc.html` (board 06),
  `design/boards/Record2Done.dc.html` (07) and
  `design/boards/Record2Mobile.dc.html` (08): numbered steps with a thin
  rule between two; a rubber stamp beside an ink pad, 200px wide under the
  name on desktop and 120px at the name's right on phones (`Band`'s `art`).
- `design/system/README.md`, "插画风格": flat colour with `ink` outlines of
  2 to 3px (`ILLUSTRATION`), at most one illustration a section, so the
  steps have none of their own.
- Tokens: `ink`, `hair`, `blue`, `solid`, `red`, `paper`, `rule-thin`,
  `space-2`, `space-4`, `space-5`, the `wave-number` style's weight. From
  `src/tokens/supplement.ts`: `RECORD` (the numbers, the text, the
  drawing's widths and its bob, all from the boards).
- The numbers are `ink`, not the boards' `red`: the design system's `red`
  means a wave formed today and the lead's height. The drawing keeps a red
  block (`red` usage: "也用于印章", also for stamps).
- The stamp bobs as the boards' `.boat` does, only when motion is allowed.

## Props

- `name`: the section's name, finished text.
- `art`: the illustration's accessible name.
- `steps`: each step's finished text, in order; the number is the place.

## States

- `default`: board 06's four steps.
- `long`: a long name and long steps.
- `zh`, `ja`: each language's own text.

## Do not

- Add a second illustration, or a stamp per step.
- Animate it from script, or keep it moving under reduced motion.
