# Categories

## Purpose

The front page's categories block ("板块"): the edition's waves grouped by
the category each topic has, one item per category with its tallest wave
first. Used by the latest front page (`apps/web`). Not an island.

## Design

- `design/system/components/Categories/README.md`: the block of the design
  the owner chose on 2026-12-19 ("B2"). Not on the boards.
- Tokens: no group of its own. The column's least width, the lead's title
  and number sizes and the heading's weight are the mosaic's
  (`--mosaic-*`); the name's tag is `paper` on `ink`.

## Props

- `title`: the heading, also the section's name; finished text.
- `note`: one line beside it.
- `categories`: `key`, `name` (in the page's language), `count` ("3
  waves") and `waves`, tallest first: `href`, `title` with its own `lang`,
  `height`, `isNew`. The first wave is the item's heading; at most
  `CATEGORY_MORE` more are drawn as rows. A category with no wave is not
  drawn.

Every text is finished text in the page's language, rendered as text.

## States

- `default`: eight categories.
- `few`: two categories.
- `one`: one category with one wave.
- `long`: a long headline; the item grows, nothing is cut.
- `zh`, `ja`: each language's own text.

## Do not

- Draw a rule, a frame, a ground or a shadow on an item: items are told
  apart by space.
- Group or order waves here: the page gives the categories in order.
- Link a category's name: there is no page per category yet.
