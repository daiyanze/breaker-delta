# Ranking

## Purpose

The front page's ranking block: the edition's tallest waves as numbered
rows, each on a bar as long as its height against the tallest, with a link
to the whole ranking (`/waves`). Used by the latest front page and by a
report's page, where the height is the wave's peak in the period
(`apps/web`). Not an island.

## Design

- `design/system/components/Ranking/README.md`: the block of the design
  the owner chose on 2026-12-19 ("B2"). Not on the boards.
- Tokens: no group of its own. The rank's column, the number's column and
  size and the title's weight are the index's (`--index-*`); the heading's
  weight is the mosaic's (`--mosaic-title-weight`); the bar is `tint`.

## Props

- `title`: the heading, also the section's name; finished text.
- `note`: one line beside it saying what the order is.
- `rows`: `href`, `title` with its own `lang`, `height`, `isNew` and
  `share` (the bar's length, a whole percent; the page computes it from
  the heights it shows). The list numbers the rows in the order given.
- `links`: links at the heading's end, in order; a report's page gives
  its earlier and later periods.
- `all`: the link to the whole ranking, after them; left out on a
  report's page.

Every text is finished text in the page's language, rendered as text.

## States

- `default`: ten waves.
- `few`: three waves.
- `one`: one wave.
- `long`: a long title; the row grows, nothing is cut.
- `report`: a report's page: two links, no whole ranking.
- `zh`, `ja`: each language's own text.

## Do not

- Draw a rule, a frame or a shadow: the bar is the only ground.
- Put the title in a light colour on a saturated bar.
- Decide a rank or a height here: the rows come in the page's order.
- Set the bar's length with a style attribute.
