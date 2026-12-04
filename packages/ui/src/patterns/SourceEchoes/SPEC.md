# SourceEchoes

## Purpose

"What it brought today" on a source group's page (#136): the group's echoes
of the day, newest first, each with the time it was first seen, the
headline as its source published it and a note (still seeking a second
source, or the wave it is part of). A row is a link to the original. Not an
island.

## Design

- Boards 22 (`design/boards/SourceDetail2.dc.html`) and 23
  (`design/boards/SourceDetail2Mobile.dc.html`), "What it brought today".
- Tokens: `ink`, `ink-2`, `blue`, `hair`, `rule-thin`, `space-1` to
  `space-5`, the `clip-headline` style (its `usage` names a clipping's
  headline, L33) and the `small` style. From `src/tokens/supplement.ts`:
  `SOURCES` (the time's and the note's columns, the headline's 20px on
  phones), `CONTROL` (a row's least height), `PAGE_HERO.measure`.
- Departures from the boards:
  - On phones the time stays beside the headline, and the note goes under
    both; board 23 puts the headline under the time too.
  - "Show the other 4" is left out: the read contract gives the day's
    echoes it has, and every one is listed.
  - With no echo the band says so in a sentence (no board draws that).
  - Gaps off the spacing scale take the nearest token (board: 10px and
    28px, 20px rows).

## Props

- `id`, `name`, `note`: the band's.
- `echoes`: newest first, each an `id`, `href` (left out when the address
  is not one to link to), `seen` (the time's text and its instant), `title`
  (the source's own words with their language) and `note`.
- `empty`: the sentence in place of the rows.

All text is finished text in the page's language, except `title`.

## States

- `default`: board 22's first three echoes, one part of a wave.
- `no-link`: an echo whose address is not one to link to: no link.
- `empty`: no echo today.
- `long`: a long headline with a long word, and a long note.
- `zh`, `ja`: each language's own text and headlines.

## Do not

- Rewrite or translate a headline: it is the source's own (design system).
- Link a URL a model wrote: the address is the echo's, from code
  (invariant 2).
