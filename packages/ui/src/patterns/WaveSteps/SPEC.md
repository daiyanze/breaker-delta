# WaveSteps

## Purpose

"How a wave forms" on the landing page (ADR 0026; #486): three steps in
order, echo, wave and verdict, each a small drawing, a numbered title and
one sentence. Server-rendered. Only `apps/landing` uses it, inside a
`Band` whose rail holds the section's name and note.

## Design

- `design/landing/LandingEn.dc.html`, `LandingZh.dc.html`,
  `LandingJa.dc.html`: the "How a wave forms" section.
- `LANDING_SECTIONS` in `src/tokens/supplement.ts`: each drawing's box
  (120px by 90px) and the narrowest step (220px)
  before the row drops a column, in place of the boards' 760px
  breakpoint, which is not one of the design system's.
- Type: the title takes the whole `headline-3` role (30px, 800, line 1.1,
  -0.01em; on a Chinese or Japanese page `base.css` gives it 900 and line
  1.3, as their boards' weight), in place of the boards' line 1.2. Its
  number is `red` and hidden from assistive technology: the `<ol>` numbers
  the steps already. No rule above a step: the landing page has no rules
  between or inside its sections (owner, 2026-12-12); the boards draw
  `rule-heavy` there.
- The drawings are the boards' shapes, coloured by class: `blue` bars,
  `sky` the pale bars and the rings, an `ink` ground line.
- The verdict's drawing is the site's `Stamp`, a `hit` and a `miss`, in
  place of the boards' hand-drawn red and grey stamps, so a verdict looks
  the same here as on the beat. They are decoration: hidden from assistive
  technology, since the sentence says the same.
- The steps are an `<ol>`; each title is an `h3` under the band's `h2`.

## Props

Finished strings in the page's language.

- `steps`: echo, wave and verdict, each a `title` and a `text`.
- `held`, `missed`: the two stamps' labels.

## States

- `default`: English.
- `long`: long titles, sentences and stamp labels, for wrapping.
- `zh`, `ja`: Chinese and Japanese, whose title weight and line differ.

## Do not

- Do not add a mascot: the section has none on the boards.
- Do not change the number of steps: the drawings are for these three.
