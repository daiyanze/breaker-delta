# Mosaic

The front page's first screen (owner, 2026-12-19, design "B2" of the front
page rework). Not on the boards: it replaces the three tiers of headlines
with the index and the newspaper box beside them on the latest front page.

## What the owner asked for

- A visitor knows the one headline to read the instant the page opens.
- Square cards on one grid, read left to right and top to bottom by rank;
  no card narrower than a sixth of the page.
- No line on a card's top, no rule between sections, no wave edges and no
  tint strips on this page: sections are cream, told apart by space.
- At most two tiles that are not waves, and each must be useful: the
  subscribe form, and one more.
- Illustrations must make physical sense, and the mascots stay: Breaker
  carries the letter on the subscribe tile, Delta naps on a pile of papers.

## The grid

Six columns from `THREE_COLUMNS_FROM`, rows of `MOSAIC.row`, `MOSAIC.gap`
between tiles:

| Row | Tiles |
| --- | --- |
| 1 and 2 | the lead (3 columns, 2 rows), ranks 2 and 3 (2 columns each, one per row), the subscribe tile (1 column, 2 rows) |
| 3 | ranks 4, 5 and 6 (2 columns each) |
| 4 | ranks 7 to 10 (1 column each), the editions tile (2 columns) |

From `TWO_COLUMNS_FROM` to there: four columns, the lead a row of its own.
Below: one column.

## Colour

A tile is its ground; text is always `ink` (or `ink-2`), so nothing is
light on a saturated colour:

- the lead: `tint`, its wave height in `on-sun` on a quarter of the `sun`;
- a wave formed today: `paper` with `MOSAIC.newTone` of `red`, its number
  and "New" in `red`;
- a wave going out: `paper` with `MOSAIC.fadingTone` of `ink`;
- every other wave: `tint`;
- the subscribe tile: `sun`, the form in the light scheme in both themes;
- the editions tile: `tint`.

## Under the tiles

The waves the mosaic has no room for, from rank 11: a list in columns of
at least `MOSAIC.moreColumn`, each row the wave height, the short title
and the change, with a link to the whole ranking.

## Not built yet

The accepted mockup also shows a one-line summary on the wide tiles, a
category on every tile, and daily, weekly and monthly reports on the
second tile. The read contracts hold none of them yet; the second tile
offers the earlier editions until the reports exist.
