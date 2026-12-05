# DataLinks

## Purpose

"Take the data" on the about page (#132), the section the footer's "Atom
feed, API and open data" links to (`/about#open`): the ways to have the
site's data without the site, each a title and a line, most of them links.
A band of its own. Server-rendered, not an island.

## Design

- Boards 09 (`design/boards/About2.dc.html`) and 10
  (`design/boards/About2Mobile.dc.html`), the band `#open`.
- Tokens: `ink` and `rule-heavy` over the grid, `hair` and `rule-thin`
  under each item, `clip-headline` for a title (the boards draw 24px at
  weight 800, the style's size at 600), `small` and `ink-2` for its line,
  `space-1`, `space-4`, `space-6` between columns (the boards draw 40px).
  From `src/tokens/supplement.ts`: `ABOUT.dataColumn`, a column's
  narrowest; a column is never wider than the band's body, so at 320px
  the grid does not widen the page.
- Departure from the boards: every item there is a link. An item without
  an `href` is text: the page passes "Daily email" without one, since its
  form is the footer's, just below.
- No motion.

## Props

- `id`, `anchor`, `name`, `note`: the band's; `anchor` is `open`, which
  the footer links to.
- `items`: `{ title, text, href? }`, in order, finished text and ready
  hrefs.

## States

- `default`: board 09's four items, the daily email without a link.
- `no-mail`: the three a site without email offers.
- `long`: a long title and line beside a short one.
- `zh`, `ja`: the site's Chinese and Japanese text.

## Do not

- Pass an item for something the site does not offer (the daily email
  when mail is off).
- Pass an href on another host for a feature that does not exist yet.
