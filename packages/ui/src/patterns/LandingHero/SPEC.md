# LandingHero

## Purpose

The landing page's first screen under its masthead (ADR 0026, #484): the
tagline, the title (the page's `h1`), the introduction and two buttons on
the left, and the day lighthouse with Breaker the gull standing on its top
edge on the right. The page draws the compact masthead above it, outside
its `<main>`, and this as the first thing inside, so the skip link skips
the navigation and the header keeps its landmark. Masthead and hero
together are one window high, at most `--landing-hero-first-screen-max`
(900px, the brief), and taller when the content needs it. Server-rendered,
not an island. Only `apps/landing` uses it.

## Design

- `design/landing/LandingEn.dc.html` (and `LandingZh`, `LandingJa`), the
  first `<section>` after the masthead.
- `LANDING_HERO` in `src/tokens/supplement.ts` (`--landing-hero-*`): the
  first screen's height and the compact masthead's (124px in one row,
  164px on a phone, measured, an upper bound: 116px between 640px and
  960px, where the stacked columns are taller than the minimum anyway; where the masthead wraps, 960px to about
  1050px, the first screen is that much taller), the tagline (22px italic `display`, `red`), the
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
  theme's tokens by class: `tint` sky, `sun` beam and lamp, `solid` rock
  and near sea, `paper` tower and foam, `red` bands and roof, `sky` and
  `blue` the far and middle sea, and `ink` every outline (edge, lamp,
  mullion, rail, mast), as on the footer's lighthouse. The frame is
  `control-outline` in `ink` with `shadow-clip`. In the dark theme it
  becomes a night scene, as the owner chose on 2026-12-10 (#512): the sky and far sea darken, the
  middle sea lightens (dark `blue`), so the depth order turns over, the
  tower and the foam take the dark `paper`, and the outlines the light
  `ink`.
- The gull is `Mascot` (`breaker`, `standing`), the board's pose, at 120px
  rather than the pose's own 160px. One mascot in this illustration
  (`design/system/components/Mascot/README.md`).
- The two columns stack by wrapping when there is no room for both: below
  about 1056px (520 + 72 + 400 plus the page's margins), as the board's
  flex values give, so on a 1024px laptop the picture is under the copy.
- Chinese and Japanese follow their boards: the tagline is upright at
  `cjk-emphasis-weight` (the boards' 500); the title is
  `clamp(40px, 5.8vw, 76px)` at line 1.2 with `cjk-title-tracking`; the
  introduction 19px at line 1.75.

## Props

- `tagline`, `title`, `intro`: finished text in the page's language.
- `primary`, `secondary`: `{ href, label }`, the beat and the page's own
  "how a wave forms" section.
- `pictureLabel`, `gullLabel`: what the picture and the gull show, read out
  in their place.

## States

- `default`: the board's English.
- `long`: a long title, introduction and button label.
- `zh`, `ja`: the approved Chinese and Japanese.

## Do not

- Do not put a second mascot in the picture.
- Do not write the beat's address here; the page passes it.
- Do not put the masthead inside it: the masthead belongs outside `<main>`.
