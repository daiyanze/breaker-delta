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
- The first run's drawing is board 17's and 18's: "A calm sea at sunrise
  with a small sailboat", the board's `svg` (`viewBox 0 0 1216 230`) with
  its shapes, colours (`sun`, `ink`, `blue`, `red`, `paper`, `solid`) and
  line widths, under the paragraph across the content width, `space-7`
  below the button (the board's 40px is `space-7`). The README allows one
  drawing per case, so the drawing is optional: only the first run passes
  one. It does not move: the board gives it no motion.
- Board 17 also draws a second button and two more bands of setup steps
  ("Before the first edition", "What shows up, and when"); the README makes
  the empty state one paragraph with at most one button, so the second
  button is left out here and the two bands are left to the owner (#137).

## Props

- `title`: what is missing, a short sentence, finished text in the page's
  language. Rendered as an `h2`: the page's `h1` is the masthead's or the
  page header's.
- `text`: when it will arrive and why it is not here yet, finished text.
- `action`: `{ href, label }`, the one thing a reader can do now, as a
  link; left out when there is nothing to do. One object, so a second
  button cannot be passed.
- `sunrise`: the accessible name of the sunrise drawing, finished text;
  left out, there is no drawing. The front page passes it on the first run
  only.

## States

- `default`: the README's sample with its button and the sunrise.
- `no-action`: the title and the text alone, as after a scan that found no
  wave.
- `long`: a long title, a text with a word wider than a phone, and a long
  button label: words break, nothing scrolls sideways.
- `zh`, `ja`: the default in each language.

## Do not

- Pass more than one action, or put a second button next to it.
- Put it inside a `Band`: it carries its own rule and space.
- Pass the sunrise in any case but the first run, or add another drawing
  without the design giving the case one (one per case, none reused from
  another page).
- Animate the sunrise: the board does not.
