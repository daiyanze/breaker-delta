# RunYourOwn

## Purpose

"Run your own" on the about page (#132), the section the footer's "Run
your own radar" links to (`/about#own`): the ways to run the same code,
each with what it needs, a command where there is one, and where to read
more, and the band's link to the repository. A band of its own.
Server-rendered, not an island.

## Design

- Boards 09 (`design/boards/About2.dc.html`) and 10
  (`design/boards/About2Mobile.dc.html`), the band `#own`.
- Tokens: `ink` and `rule-heavy` over the ways, `hair` and `rule-thin`
  under each, `headline-3` for a way's heading (the boards draw 28px at
  weight 800 and line 1.1), `small` and `tint` for the command (the boards
  draw 16px), `space-2`, `space-3`, `space-5`, `space-8` between the
  columns (the boards draw 56px), `control-min-height` for the links.
- The command is in the browser's own code face: the design names no
  monospace family, and a family name may not be written outside the
  tokens. It wraps at its spaces, so at 320px it never widens the page.
- Departure from the boards: their ways are `flex: 1 1 300px` and wrap.
  Here they are one column below the two-column breakpoint
  (`TWO_COLUMNS_FROM`) and two from it.
- No motion.

## Props

- `id`, `anchor`, `name`, `note`: the band's; `anchor` is `own`, which the
  footer and the classifieds link to.
- `link`: `{ href, text }`, the band's link, the repository.
- `ways`: `{ title, text, command?, link }` for each way, in order,
  finished text; `command` is shown as it is given.

## States

- `default`: board 09's text, with the README's command for the board's
  "[INSTALL COMMAND]".
- `long`: long headings and links, a long command, a short sentence beside
  a long one.
- `zh`, `ja`: the site's Chinese and Japanese text.

## Do not

- Show a command the repository does not document.
- Link a guide on another host: the page passes links into the repository.
