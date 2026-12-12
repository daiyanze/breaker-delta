# Footer

## Purpose

The footer every public page ends with (#111): the subscribe form and a
column of links, the lighthouse illustration, and a solid bar of short
notes and links (Privacy, Terms; #150). Used by the front page today; every public page takes it as it
lands. Not an island: the motion is CSS only.

## Design

- `design/boards/Front2.dc.html` and `design/boards/FrontMobile.dc.html`
  (boards 01 and 02): the footer markup and its keyframes (`drift`,
  `sweep`, `bob`).
- `design/boards/Consent2.dc.html` (board 48), "In the footer, after an
  answer": Privacy and Terms as links in the solid bar, in its `small`
  type. They are underlined, where the board draws them plain, so they read
  as links among the notes, and at least `control-min-height` tall; the
  board's "Cookie choice" link is #155's. They sit side by side as the
  board draws them, on a phone on the line after the notes, and the bar's
  padding is only what a link's height leaves of board 01's (6px over the
  line, 22px under it), so the bar is no taller than the board's (#518).
- `design/system/README.md`: "图和动效清单" (页尾: three wave layers
  flowing against each other, a sailboat, the lighthouse, the beam 7
  seconds there and back), "颜色" (dark mode: `solid` deeper than the
  page, so waves and rock are silhouettes; the beam's 55% yellow is the
  one translucent colour).
- `design/system/components/Button/README.md`: the solid button, only for
  subscribing.
- Tokens: `rule-heavy` on top, `headline-3` for the form's heading line,
  `small` for the bar, `space-*`, `content`; colours `ink`, `paper`, `sun`,
  `solid`, `sky`, `blue`, `red`.
- From `src/tokens/supplement.ts`: `--control-height` and
  `--control-outline` (the Button README's 2px outline), the phone gutter
  (`--page-gutter`), `TWO_COLUMNS_FROM`, and `FOOTER` as `--footer-*`: the
  beam's opacity and sweep time (README), and the wave, beam and boat
  timings and angles and the links' weight (boards 01 and 02 only, taken
  as drawn: an agent's choice for the owner to accept, #111).
- Where this differs from the boards: the heading line is `headline-3`
  (30px) at every width, as no token is board 01's 34px; the front wave's
  ripples are `sky` at full strength, not 40% (README: no translucent
  colour but the beam); the right beam is drawn on to x 1520, so its end
  never shows inside the view while it sweeps; board spacings with no token
  (40px, 10px, 6px, 22px) take the nearest `space-*`.
- The pointer's target (#141): a link in the bar (a short Chinese or
  Japanese word is narrower than a control) keeps its look and takes a hit
  area at least `control-min-height` each way, an `::after` inset by
  `--control-hit-inset` (`CONTROL.hitInset`).

## Props

- `subscribe`: `SubscribeForm`'s props but the field's id, which is the
  footer's own: the form's `action`, its heading line `label`, the field's
  `placeholder`, the `button`, `sending` and `invalid` texts, and the
  server's `answer` with the typed `value` (#145). Left out, no form: the
  site hides it when it sends no email (#81).
- `anchor`: an id for the block that holds the form, so the masthead's
  subscribe link can jump to it. A page has one footer; the catalog, which
  shows several, leaves it out.
- `navLabel`: the links' landmark name ("Footer").
- `links`: each `href`, `label` and an optional `short` label for phones,
  where two links share a row.
- `art`: the illustration's accessible name.
- `notes`: the bar's lines; the first sits at the start, the rest at the
  end.
- `barLinks`: links in the bar after the notes, each `href` and `label`
  (the privacy policy and the terms, #150); left out, none. In the notes'
  light `paper`.
- `rule`: `false` leaves out the rule above the form and the links (the
  landing page, owner, 2026-12-12).
- `beats`: the "Sister beats" list (`design/landing/BeatSite.dc.html`,
  ADR 0026 section 11, #491), above the form inside the page width: the
  `title` in the section style, then each of `links` (the other beats,
  never this site's) and `all` ("All beats") as a column under a
  `rule-heavy` rule, its `name` a link in the display face at the beat
  tile's name size, its `line` in `ink-2` under it. Three columns from the
  two-column breakpoint, as on the board; one on phones. Left out, nothing
  is drawn. The heading's id is the footer's own, like the field's.

All text is finished text in the page's language.

## States

- `default`: the form, four links, one note.
- `no-form`: the site sends no email, so no form.
- `links`: Privacy and Terms in the bar.
- `long`: a long heading line, button, link and two long notes, so the
  wrapping is in the shot.
- `zh`, `ja`: each language's own text.
- `beats`, `beatsOne`, `beatsZh`, `beatsJa`: "Sister beats" with two beats
  and "All beats", with one beat and no directory (and no form), and in
  Chinese and Japanese.

The form's answers (sending, sent, wrong format, already subscribed, could
not save) are `SubscribeForm`'s states (#145).

## Do not

- Put the form in a page without a delivery method set up.
- Animate it from script, or keep it moving under reduced motion.
- Change the drawing's view box: the phone crop and the motion are shares
  of it (`Footer.css`).
