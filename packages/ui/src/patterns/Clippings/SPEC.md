# Clippings

## Purpose

The topic page's "The clippings" band (#128): the topic's echoes as
`Clipping`s in newspaper columns, in time order, with the count and what
the tiles mean in the rail. One screen of them shows; "Read all N echoes"
opens the rest under itself, in time order too. Not an island: the rest is
a `<details>`, so it opens and closes with JavaScript off as well.

## Design

- Boards 03 (`design/boards/Topic2.dc.html`) and 04
  (`design/boards/Topic2Mobile.dc.html`), "The clippings";
  `design/system/components/Clipping/README.md` (the turns, two columns on
  desktop and one on phones).
- Tokens: `space-1` to `space-5`, `radius-tile`, `ink`, the `Band` and the
  `Button`. From `src/tokens/supplement.ts`: `CLIPPINGS` (the turns, the
  column's width, the sample tiles' size), `SOURCE_TILE.border`. How many
  clippings one screen is, `CLIPPINGS_SCREEN` (the boards' six), is the
  page's to apply.
- Two columns where two of 300px fit, else one, as board 03's `columns: 2
  300px`: one at 320 to 640 wide and at 960 and 1024, where the rail takes
  its place; two at 768, 1280 and 1440.
- Departures from the boards: the button reads "Read all 31 echoes" (the
  issue and the `button` style's sample; boards: "Show the other 25
  echoes"); a sample tile's corner is `radius-tile`, the source tile's
  (boards: 6px); the gap between columns and between clippings is `space-5`
  on desktop and `space-4` between clippings on phones (28px, 22px, 16px);
  on phones the note keeps its sentence about feed groups (board 04 leaves
  it out).
- The README says a clipping stands for an independent source, the issue
  that the echoes are clippings in time order. Both hold: the page puts
  each source's first echo on the first screen, with that source's count,
  and every other echo is a clipping without one.

## Props

- `id`, `name`, `note`: the band's, finished text.
- `legend`: the text for the solid and for the outlined tile; leave one out
  when no clipping on the page has it.
- `items`: the first screen, in the order to show it.
- `rest`: the others, with the button's text closed (`all`, which names the
  number of all the echoes) and open (`fewer`). Left out when nothing is
  left: then there is no button.
- `open`: starts opened, for the catalog; pages leave it out.

## States

- `default`: boards 03 and 04's six clippings and the button.
- `open`: the rest opened, and the button's other text.
- `one`: one echo: no button, one kind of tile in the legend.
- `long`: addresses with no space and long headlines among short ones, a
  button whose text wraps on phones.
- `zh`, `ja`: the band's text in each language; the headlines stay the
  sources' own.

## Do not

- Reorder the clippings by anything but time, or leave an echo out: every
  echo of the topic is in `items` or `rest`.
- Put more in `all` than is there: its number is the number of clippings.
