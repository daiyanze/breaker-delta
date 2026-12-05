# AboutComic

## Purpose

The three-panel comic at the top of the about page (#132): an echo, a
wave, a verdict, each a drawing, a numbered heading and a sentence. It
comes right under the page's `PageHero`. Server-rendered, not an island.

## Design

- Boards 09 (`design/boards/About2.dc.html`) and 10
  (`design/boards/About2Mobile.dc.html`), the `ol` of `.panel`s under the
  title. The drawings are the boards' shapes and line widths.
- Tokens: `ink`, `ink-2`, `hair`, `paper`, `blue`, `sky`, `red` for the
  drawings; `headline-3` for the heading (the boards draw 28px at weight
  800 and line 1.1; `headline-3`, 30px, 800, 1.1, is the scale's nearest
  role, a third-tier title); `body` and `ink-2` for the sentence; `space-3`
  inside a panel, `space-6` between panels, `space-5` above (`space-6` on
  desktop) and `space-7` below (`space-8` on desktop). From
  `src/tokens/supplement.ts`: `ABOUT.panelBorder`, the drawing's frame.
- Departure from the boards: their row is `flex: 1 1 260px` and wraps, so
  between 568px and 840px it would stand two panels over one. Here the
  panels are one column below the two-column breakpoint
  (`TWO_COLUMNS_FROM`) and three columns from it.
- No motion: the boards draw none for the comic.

## Props

- `echo`, `wave`, `verdict`: each `{ title, text, art }`, finished text in
  the page's language; `art` is the drawing's accessible name.
- `verdict.stamp`: the word on the third drawing's stamp ("Hit").

## States

- `default`: boards 09 and 10's text.
- `long`: a long heading and a long sentence with a long word in the first
  panel, short text in the others, which sets how the panels line up.
- `zh`, `ja`: the site's Chinese and Japanese text.

## Do not

- Add a fourth panel or reorder them: the comic is the order echo, wave,
  verdict.
- Colour a shape with an attribute or a literal: every shape takes a token
  colour by its class, so it changes with the theme.
- Put text in a drawing other than the stamp's word.
