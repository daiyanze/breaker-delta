# Footer

## Purpose

The footer every public page ends with (#111), as one picture (owner,
2026-12-13): a strip of sea with the lighthouse, whose beam carries the
subscribe form, three waves with a sailboat, and the deep water with the
site's name, the links in titled columns by subject (owner, 2026-12-19)
and the short notes. Used by
every public page of the site and by the landing page. Not an island: the
motion is CSS only.

## Design

- `design/boards/Front2.dc.html` and `design/boards/FrontMobile.dc.html`
  (boards 01 and 02): the footer's parts (form, links, lighthouse, waves,
  sailboat, notes), the sailboat's drawing and the keyframes (`drift`,
  `sweep`, `bob`).
- `design/boards/Consent2.dc.html` (board 48), "In the footer, after an
  answer": Privacy and Terms as links after the notes, in the `small`
  type. They are underlined, where the board draws them plain, so they read
  as links among the notes, and at least `control-min-height` tall; the
  board's "Cookie choice" link is #155's. They sit side by side as the
  board draws them, on a phone on the line after the notes (#518). Since
  2026-12-19 Privacy and Terms stand in the "About" column, and only a link
  that belongs to no column (the cookie choice) comes after the notes.
- No board draws the columns: the owner chose them from a mockup
  (2026-12-19, "分栏分主题设计，纵向列表链接"). The name in the display
  face with one line under it, then each column: its title in `sun`, so it
  reads as a title and not one more link, and its links under it, each at
  least `control-min-height` tall. Two columns to a row on phones; from the
  two-column breakpoint one row beside the name (`FOOTER_SCENE.brandShare`,
  `navShare`).
- `design/system/README.md`: "图和动效清单" (页尾: three wave layers
  flowing against each other, a sailboat, the lighthouse, the beam 7
  seconds there and back), "颜色" (dark mode: `solid` deeper than the
  page, so waves and rock are silhouettes).
- `design/system/components/Button/README.md`: the solid button, only for
  subscribing.
- Where this differs from the boards (owner, 2026-12-13, from the mockups
  the owner chose; no board draws it): no `rule-heavy` rule on top and no
  separate bar. The footer's top edge is straight (owner, 2026-12-19: no
  wave between sections; until then it began with one) and its sky is `tint`. The beam is solid: `sun` in the light theme, and
  in the dark theme the landing hero's beam (`sun` at 55% over the sky,
  mixed solid; owner, 2026-12-18: one beam colour on both sides and on the
  landing page). It is a wedge from the lamp to the window's left edge with
  the form on it, its field and button in the light scheme's colours in
  both themes. Its words are the landing hero title's: `on-sun` by day,
  the night's light `ink` at night (owner, 2026-12-18); the privacy link and
  an error take them too, as `ink-2` and `red` are too close to the beam. The wedge and the short beam
  on the other side turn together about the lamp, by the same angle
  (`FOOTER_SCENE.beamFrom`, `beamTo`; owner, 2026-12-18), 7 seconds there
  and back; the form stays still and inside the wedge. On phones the beam fills the sky above
  two rays, from the sky's straight top edge. The links are columns in the deep
  water (`solid`), in the light `paper` like the notes. Breaker flies over
  with the letter (`Mascot`, `breaker`, `letter`). The light theme draws
  the day (a cloud) and the dark theme the night (the moon, stars, the
  lamp's light on the water). The lighthouse is the landing page's design
  (`LandingHero/scene.tsx`: its measures, band, delta, gallery, lamp and
  roof), seen level from the sea and not from above, with no hut. The waves
  are the edge wave's shape, each a strip that drifts one period.
- Tokens: `headline-3` for the form's heading line, `small` for the
  notes, `space-*`, `content`; colours `ink`, `paper`, `tint`, `sun`,
  `on-sun`, `solid`, `sky`, `blue`, `red`.
- From `src/tokens/supplement.ts`: `--control-height`, the phone gutter
  (`--page-gutter`), `TWO_COLUMNS_FROM`, `WAVE_EDGE` as `--wave-edge-*`,
  `FOOTER` as `--footer-*` (the wave, beam and boat timings and angles and
  the links' weight, from boards 01 and 02 as drawn) and `FOOTER_SCENE` as
  `--footer-scene-*` (every size and place in the picture: the agent's
  values, for the owner to accept).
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
- `brand`: the site's `name` and one `line` about it, before the columns;
  left out, the columns take the whole row.
- `columns`: each a `title` and its `links` (`href`, `label` and an
  optional `rel`, such as `me` on the project's own account elsewhere). A
  column with no link is left out. Each list is named by its title.
- `art`: the illustration's accessible name.
- `notes`: the lines in the deep water; the first sits at the start, the
  rest at the end.
- `barLinks`: links after the notes that belong to no column, each `href`
  and `label` (the cookie choice, #155); left out, none. In the notes'
  light `paper`.
- `beats`: the "Sister beats" list (`design/landing/BeatSite.dc.html`,
  ADR 0026 section 11, #491), above the picture inside the page width: the
  `title` in the section style, then each of `links` (the other beats,
  never this site's) and `all` ("All beats") as a column under a
  `rule-heavy` rule, its `name` a link in the display face at the beat
  tile's name size, its `line` in `ink-2` under it. Three columns from the
  two-column breakpoint, as on the board; one on phones. Left out, nothing
  is drawn. The heading's id is the footer's own, like the field's.

All text is finished text in the page's language.

## States

- `default`: the form, the name, four columns, two notes.
- `no-form`: the site sends no email, so no form.
- `bar-link`: the cookie choice after the notes.
- `bare`: no name, and a column with no link, which is left out.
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
- Move the lamp in the lighthouse's drawing without `FOOTER_SCENE`'s
  `lampEnd` and `lampRise`: both beams start there (`Footer.css`).
- Sway the wedge so far that the form leaves it, or put `ink-2` or `red`
  words on it.
