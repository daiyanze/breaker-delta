# NotFound

## Purpose

What a reader sees at an address the site does not have (#138): a lifebuoy
on the sea, one sentence as the page's heading, a line on why there is
nothing here, and two ways out, the front page and search. The site serves
it with status 404 for every unknown path, in the path's language. Not an
island.

## Design

- Board 21 (`design/boards/NotFound2.dc.html`) and
  `design/system/components/EmptyState/README.md`, whose 404 row asks for
  the lifebuoy, one sentence and two ways out: the front page and search.
- The heading is the README's: `display` italic 38px (the `section` style;
  32px on phones, `--phone-section-size`). Board 21 draws it at 56 to 116px,
  weight 900, upright; the README wins. Chinese and Japanese take
  `cjk-emphasis-weight` in place of italic, with the CJK title line and
  tracking. The text is `body` in `ink-2` (board 21 draws 22px), at most
  `--empty-state-measure` wide (the board's 28em is close; the README gives
  no width).
- The README allows one button, so the front page is a `Button` and search
  a link, as `SearchNone` does (board 21 draws two buttons). Board 21's
  second way out is the Echoes page; the README and the issue say search.
- Layout: the text column and the lifebuoy side by side from 960px
  (`TWO_COLUMNS_FROM`), level with each other, the gap `space-6` and
  `space-8` (board 21: 32px and 72px); one column on phones, the lifebuoy
  under the ways out. Space above and below is the band's (`space-7`,
  `space-8`; the board draws 64px and 96px).
- The lifebuoy is board 21's: a ring of radius 54, 38 wide, in `red` and
  `paper` quarters, tilted 12 degrees, outlined in `ink`, on bands of `sky`
  and `blue` sea, a gull in `ink`; at most `NOT_FOUND.art` (360px) wide.
  Board 21 makes it bob and the waves drift; it is kept still here, as the
  other page drawings of the empty states are (`EmptyState`'s sunrise).
  Board 21 also draws a lighthouse under the section; the README allows one
  drawing per case, so it is left out.

## Props

- `title`: the heading, the page's `h1`, finished text.
- `text`: why there is nothing at this address.
- `home`: the first way out, a button (`href`, `text`): the front page.
- `search`: the second, a link (`href`, `text`): search.
- `lifebuoy`: the drawing's accessible name.

## States

- `default`: board 21's text, with search as the second way out.
- `long`: a heading and a text with a word wider than a phone, and long
  labels: words break, nothing scrolls sideways.
- `zh`, `ja`: each language's own text, the heading without italic.

## Do not

- Add a third way out or a second button (`EmptyState` README).
- Reuse the lifebuoy on another page: each illustration is used once.
- Use it for a page that failed to load: that is `EmptyState` with a retry.
