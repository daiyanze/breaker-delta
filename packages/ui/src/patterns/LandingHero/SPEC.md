# LandingHero

## Purpose

The landing page's first screen (ADR 0026, #484): the compact masthead it
is given, then the tagline, the title (the page's `h1`), the introduction
and two buttons on the left, and the day lighthouse with Breaker the gull
standing on its top edge on the right. One window high, at most
`--landing-hero-first-screen-max` (900px, the brief), and taller when its
content needs it. Server-rendered, not an island. Only `apps/landing` uses
it.

## Design

- `design/landing/LandingEn.dc.html` (and `LandingZh`, `LandingJa`), the
  first `<section>` after the masthead.
- `LANDING_HERO` in `src/tokens/supplement.ts` (`--landing-hero-*`): the
  first screen's height, the tagline (22px italic `display`, `red`), the
  title (`clamp(46px, 7vw, 96px)`, weight 900, line 0.95, tracking −0.03em),
  the introduction (22px, line 1.6, at most 620px), the two columns (520px
  and 400px, at least 240px), the picture's 72px drop, and the gull (120px
  wide, 32px from the picture's left, 86px above its top edge).
- Spacing from the scale where the board's numbers are near: between the
  columns `space-6` and `space-8` (the board's 40px and 72px), inside the
  copy `space-5`, between the buttons `space-3`, and around the body
  `space-6` above and `space-7` below (the board's 40px and 56px).
- Buttons: `Button`, `solid` for the main action and the default outline
  for the second, as the board draws them.
- The picture is the board's square drawing (the product's icon drawn
  large) with the board's shapes and coordinates; its colours are the
  theme's tokens by class, as the footer's lighthouse is: `tint` sky, `sun`
  beam and lamp, `solid` rock and near sea, `paper` tower and foam, `red`
  bands and roof, `sky` and `blue` the far and middle sea. The frame is
  `control-outline` in `ink` with `shadow-clip`.
- The gull is `Mascot` (`breaker`, `standing`), the board's pose, at 120px
  rather than the pose's own 160px. One mascot in this illustration
  (`design/system/components/Mascot/README.md`).
- The two columns stack by wrapping when there is no room for both.
- Chinese and Japanese: the tagline is upright at `cjk-emphasis-weight`,
  and the title takes `cjk-title-line` and `cjk-title-tracking`, as the
  site's other large titles do.

## Props

- `masthead`: the page's masthead (`Masthead` with `compact`), inside the
  first screen.
- `tagline`, `title`, `intro`: finished text in the page's language.
- `primary`, `secondary`: `{ href, label }`, the beat and the page's own
  "how a wave forms" section.
- `pictureLabel`, `gullLabel`: what the picture and the gull show, read out
  in their place.

## States

- `default`: the board's English, without a masthead.
- `page`: with the compact masthead, as the page shows it.
- `long`: a long title, introduction and button label.
- `zh`, `ja`: the approved Chinese and Japanese.

## Do not

- Do not put a second mascot in the picture.
- Do not write the beat's address here; the page passes it.
