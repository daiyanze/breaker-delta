# SearchNone

## Purpose

What the search page shows when nothing matched (#142): a telescope over
the sea, one sentence as the heading, a line of advice, and two ways out.
Used by the search page in `apps/web` under `SearchBox`. Not an island.

## Design

- Board 28 (`design/boards/SearchNone2.dc.html`), and
  `design/system/components/EmptyState/README.md`: the heading in `display`
  italic 38px (the `section` style; 32px on phones, `PHONE.sectionSize`),
  the advice 17px `ink-2` (`body`; board 28 draws 19px: the README wins),
  at most one button. So the first way out is a `Button` and the second a
  link (board 28 draws two buttons).
- Laid out as a `Band`: the drawing in the rail, the rest in the content
  column, under `rule-heavy` as board 28 draws it; on phones the drawing
  above the rest.
- The telescope is board 28's, its lines `illustration-stroke` (the design
  system's 2 to 3px; the board draws 3) and its rims `SEARCH.rim`; its
  width `SEARCH.art`. Colours: `blue` and `sky` for the sea, `paper`, `sun`
  and `ink` for the telescope, so it takes the theme. Chinese and Japanese
  headings take `cjk-emphasis-weight` in place of italic.

## Props

- `title`: the heading, finished text with the query in it.
- `text`: the advice under it.
- `primary`: the first way out, a button (`href`, `text`).
- `secondary`: the second, a link (`href`, `text`).

## States

- `default`: board 28: "quantum toaster", the front page and the Echoes page.
- `long`: a query wider than the column in the heading, and long counts.
- `zh`, `ja`: each language's own text, the heading without italic.

## Do not

- Add a third way out or a second button (`EmptyState` README).
- Reuse the telescope on another page: each illustration is used once.
- Show it when something matched in any section.
