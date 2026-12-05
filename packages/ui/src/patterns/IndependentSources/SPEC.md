# IndependentSources

## Purpose

"What counts as independent?" on the about page (#132): why many outlets
can be one voice, the two roles a source group plays (where stories start,
where they spread), and what a wave needs, with a link to the sources
page. A band of its own. Server-rendered, not an island.

## Design

- Boards 09 (`design/boards/About2.dc.html`) and 10
  (`design/boards/About2Mobile.dc.html`), the band `#indep`.
- Tokens: `ink` for the squares, `radius-tile` for their corners (the
  source tile's, which these squares stand for; the boards draw 6px),
  `body` for the text (the boards draw 20px, 19px on phones, a size the
  scale has no role for), `space-3`, `space-4`. From
  `src/tokens/supplement.ts`: `ABOUT.swatch` and `ABOUT.swatchBorder`, the
  square; `PAGE_HERO.measure`, the paragraphs' widest (the boards draw
  34em, the page header 30em; one measure on the page).
- Departure from the boards: they put "See every source we read" in the
  content column. Here it is the band's `link`, in the rail under the name
  on desktop and after the content on phones, as `design/system/README.md`
  ("版式") puts a band's one link in the rail.
- No motion.

## Props

- `id`, `name`: the band's.
- `text`: the first paragraph.
- `roles`: `{ name, text, kind }`, origin first; `kind` picks the square,
  filled (`origin`) or outlined (`pickup`).
- `rule`: the paragraph after the roles.
- `link`: `{ href, text }`, the sources page.

## States

- `default`: board 09's text, the wave threshold at the settings' default.
- `long`: a long name, a long role and a long link.
- `zh`, `ja`: the site's Chinese and Japanese text.

## Do not

- Name a source here: the sources page lists them from the read model.
- Add a third role: the read model has two (`first_hand`, `relaying`).
