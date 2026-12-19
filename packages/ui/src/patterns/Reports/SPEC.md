# Reports

## Purpose

The front page's reports block: the daily, the weekly and the monthly
report as three tiles, each naming its period, its tallest wave and the
next ones, and linking to the report's page. Used by the latest front page
and the reports page (`apps/web`). Not an island.

## Design

- `design/system/components/Reports/README.md`: the block of the design
  the owner chose on 2026-12-19 ("B2"). Not on the boards.
- Tokens: no group of its own. The gap, the type sizes and the heading's
  weight are the mosaic's (`--mosaic-*`); a tile's ground is `tint`.

## Props

- `title`: the heading, also the section's name; finished text.
- `note`: one line beside it.
- `tiles`: `kind` (the key), `name`, `period`, `href`, `action` (the
  link's text), `figures` (one line) and `waves`, tallest first: `title`
  with its own `lang`, `height` (the peak in the period) and `isNew`. The
  first wave is the tile's headline; at most `REPORT_LINES` more are
  listed.

Every text is finished text in the page's language, rendered as text.

## States

- `default`: three reports.
- `few`: one wave in each.
- `one`: one report.
- `long`: a long headline; the tile grows, nothing is cut.
- `zh`, `ja`: each language's own text.

## Do not

- Draw a rule, a frame, a top bar or a shadow on a tile: a tile is its
  ground.
- Put light text on a saturated ground.
- Link a wave inside a tile: the tile is one link, to the report.
- Compute a peak or a count here: the page gives finished figures.
