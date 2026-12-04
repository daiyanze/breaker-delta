# ScanHistory

## Purpose

"Has it missed scans?" on a source group's page (#136): the group's last
scans, oldest first, as a strip of cells, with a legend and the counts in a
sentence. It is the history behind the status the page's header gives. Not
an island.

## Design

- Boards 22 (`design/boards/SourceDetail2.dc.html`) and 23
  (`design/boards/SourceDetail2Mobile.dc.html`), "Has it missed scans?".
- Tokens: `ink`, `ink-2`, `sun`, `red`, `space-1` to `space-5`, the `small`
  type style. From `src/tokens/supplement.ts`: `SOURCES.scans` (the strip's
  widest, 522px), `PAGE_HERO.measure` (the sentence's).
- The cells are board 22's: 16 by 20 in the strip's own units, 6 apart, 24
  to a row (`SCANS_PER_ROW`); a late or missed cell's frame is 2 units, a
  missed one has a cross. The strip is always a full row wide in its own
  units, so with fewer scans the cells keep their size.
- Reported, late and missed differ by shape (filled, framed and filled,
  framed and crossed) as well as by colour.
- Departures from the boards: the sentence gives the counts only. Board
  22 adds that a missed scan means stories "that started here" came late,
  which is not true of a relaying group. With no scan the band says so in
  a sentence (no board draws that). Gaps off the spacing scale take the
  nearest token.

## Props

- `id`, `name`, `note`: the band's.
- `scans`: `reported`, `late` or `missed`, oldest first.
- `label`: the strip's text alternative, with the counts.
- `legend`: the word for each result.
- `summary`: the counts as a sentence. `empty`: the sentence in place of
  all of it when there is no scan.

All text is finished text in the page's language.

## States

- `default`: board 22's 48 scans, two late and one missed.
- `failing`: the last four missed.
- `few`: five scans, fewer than a row.
- `empty`: no scan yet.
- `zh`, `ja`: each language's own text.

## Do not

- Tell the results apart by colour alone.
- Stretch the cells to fill the width when there are few scans.
