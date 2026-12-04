# WaveEchoes

## Purpose

The Echoes page's "Already in a wave" section (#135): the day's echoes that
belong to a wave, one row each, in a `Band`. A row is one link, to the
wave's topic page: the source's tile, name and time, the source's own
title, which wave it is part of and that wave's height. Not an island: the
rows past the first screen are in a `<details>`.

## Design

- `design/boards/Echoes2.dc.html` (board 13) and
  `design/boards/Echoes2Mobile.dc.html` (board 14), section "Already in a
  wave"; the tile from `design/system/components/SourceTile/README.md`.
- Tokens: `ink`, `ink-2`, `blue`, `hair`, `space-1` to `space-5`,
  `rule-thin`, the `clip-headline` style for the title on desktop (the
  boards' 24px; `tokens.json` names it for the titles of clippings, notices
  and classifieds), the `small` style for the time and the wave, the
  `wave-number` weight for the height. From `src/tokens/supplement.ts`:
  `ECHOES` (the three parts' widths, the title's 20px on phones, the
  height's 26px) and `ECHOES_SHOWN.rows` (4, the rows the boards draw).
  The button is `Button`'s class on the `<summary>`, as in `Ledger`.
- The source tile is `SourceTile` at `size="small"`, outlined, with the
  generic icon of the source's kind: the same tile, in the same markup, as
  in a `ClassifiedAd` (issue 135: "Source icons are drawn the same way in
  both halves"; the test compares the two).
- On phones the source and the wave each take the row's width, so a row is
  three lines (board 14); from the two-column breakpoint they take board
  13's widths (230px and 250px) beside a title of at least 280px, and wrap
  where the column is narrower than that.
- Departures from the boards: the gaps are tokens, `space-2` and `space-5`
  where the boards have 10px and 28px, and a row's padding `space-5` where
  they have 20px; the first row's top `space-1` where they have 4px. The
  boards' "Show 39 more" is a `<button>`; here it is the summary of a
  `<details>`, so it works without JavaScript and the rows are in the page.

## Props

- `name`, `note`: the section's name and the rail's note, finished text.
  The note is left out when there is no row.
- `rows`: one per echo, newest first: `id`; `href`, the wave's topic page;
  `source`, `{ name, kind }`; `time`, finished ("13:40"); `title`, the
  source's own title with its language; `wave`, finished text in the
  page's language ("part of Founder CEO ousted"); `height`, the wave's
  height as `@bd/core` computed it, shown rounded.
- `empty`: the sentence in place of the rows when there is none.
- `more`: `{ showAll, showFewer }`, the fold's button while folded and while
  open; without it every row shows.
- `open`: start unfolded, for the catalog's `open` state; pages leave it
  out.

## States

- `default`: board 13's four rows, so no fold.
- `folded`: seven rows, three folded under "Show 3 more".
- `open`: the same, unfolded, as a click on the button leaves it.
- `empty`: no echo in a wave: the name and the sentence.
- `long`: a long name, note and source names, titles with a word wider than
  a column, and a long wave line, so every part wraps.
- `zh`, `ja`: each language's own text; the titles stay the sources' own.

## Do not

- Write or rewrite a title here: it is the source's own.
- Link a row anywhere but the wave's topic page; the echo's own URL is the
  classifieds' and the topic page's clippings'.
- Say how many sources make a wave: that is a setting (`waveThreshold`).
- Draw the source tile any other way than a `ClassifiedAd` does.
