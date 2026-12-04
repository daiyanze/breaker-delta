# EmptyState

## Purpose

One paragraph in the content area where a page has nothing to show yet
(#137): what is missing, when it will arrive, and at most one button for
what can be done now. The front page uses it before the first scan, after
a scan that found no wave, and when the last scan is older than the site
keeps editions. Made so the list pages (Changes #134, Echoes #135, Sources
#136) can use it the same way. Server-rendered, not an island.

## Design

- `design/system/components/EmptyState/README.md` and its `preview.html`:
  the title in `display` italic 38px, the text 17px in `ink-2`, at most one
  button; one illustration at most per case. Boards 17 to 19
  (`design/boards/Empty2.dc.html`, `design/boards/Empty2Mobile.dc.html`,
  `design/boards/Quiet2.dc.html`).
- The title is the `section` type style (`--type-section-*`; its usage
  says 32px on phones, `--phone-section-size`, as the band's name). The
  text is `body`. In Chinese and Japanese the title is upright at
  `--cjk-emphasis-weight` with the CJK heading line and tracking (`CJK`),
  as the design system README says for italic.
- The preview's layout: a thin rule above (`--rule-thin`, `ink`), the parts
  stacked and left-aligned, `max-width:34em`, which is `EMPTY_STATE.measure`
  in `src/tokens/supplement.ts` (`--empty-state-measure`); the README gives
  no width. The preview's 12px gap is `space-3`; its 28px above is
  `space-5` (24px), the nearest token. Space above and below the whole
  state is the band's (`space-7` on phones, `space-8` on desktop), so it
  sits in a page as a band would.
- The button is the `Button` primitive, default variant, as the preview's
  `.btn`.
- Board 17 draws a hero with two buttons, a drawing and two more bands of
  setup steps; the README, which wins over a board, makes the empty state
  one paragraph with at most one button. No drawing is built here.

## Props

- `title`: what is missing, a short sentence, finished text in the page's
  language. Rendered as an `h2`: the page's `h1` is the masthead's or the
  page header's.
- `text`: when it will arrive and why it is not here yet, finished text.
- `action`: `{ href, label }`, the one thing a reader can do now, as a
  link; left out when there is nothing to do. One object, so a second
  button cannot be passed.

## States

- `default`: the README's sample with its button.
- `no-action`: the title and the text alone, as after a scan that found no
  wave.
- `long`: a long title, a text with a word wider than a phone, and a long
  button label: words break, nothing scrolls sideways.
- `zh`, `ja`: the default in each language.

## Do not

- Pass more than one action, or put a second button next to it.
- Put it inside a `Band`: it carries its own rule and space.
- Add a drawing here without the design giving the case one (one per case,
  none reused from another page).
