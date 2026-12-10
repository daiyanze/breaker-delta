# WaveField

## Purpose

The track record's "Every wave so far" (#130): one `VerdictMark` per
registered wave, laid out as a field by `VerdictMarks`, with its name and a
line about it. Used on `/record`. Not an island.

## Design

- `design/boards/Record2.dc.html` (board 06),
  `design/boards/Record2Done.dc.html` (07) and
  `design/boards/Record2Mobile.dc.html` (08): the name and its line beside
  the marks, above them on phones, under a `rule-heavy` rule.
- `design/system/components/VerdictMark/README.md` for the marks and the
  legend (`VerdictMarks`).
- Tokens: `ink`, `ink-2`, `rule-heavy`, `space-1`, `space-4`, `space-5`,
  `space-7`, the `small` type style. From `src/tokens/supplement.ts`:
  `RECORD` (the name's size, line and weight, the two parts' widths) and
  `CJK`.
- The boards' thin rule at its foot is the top rule of the `Band` that
  follows, so a page puts a `Band` after it.
- The boards show no page without waves; the sentence for that case is the
  agent's (design system "文字": "没有数据时直说", say plainly that there is
  no data).

## Props

- `id`: unique on the page; the heading's id is `field-<id>`.
- `name`: the section's name, finished text.
- `note`: how many waves and how to read them; left out with none.
- `field`: the `VerdictMarks` props.
- `empty`: the sentence in the field's place when `field.marks` is empty.

## States

- `default`: board 07's 41 waves.
- `waiting`: board 06: every mark empty.
- `empty`: no wave registered.
- `long`: a long name, note and legend.
- `zh`, `ja`: each language's own text.

## Do not

- Put a hit rate in it: the score is `RecordHero`'s.
- Draw a bottom rule: the next `Band` has it.
