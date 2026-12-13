# LandingHero

## Purpose

The landing page's first screen under its masthead (ADR 0026, #484; the
scene, owner, 2026-12-12): the tagline, the title (the page's `h1`), the
introduction and two buttons over an open sea seen from above at about 45
degrees, which fills the window's width and reaches up behind the
masthead. At the right (under the copy on phones) the island: the
lighthouse of the product's icon, the newspaper box with Delta the cat on
top, a pier, a boat. The page draws the compact masthead above it, outside
its `<main>`, and this as the first thing inside, so the skip link skips
the navigation and the header keeps its landmark. Masthead and hero
together are one window high, at most `--landing-hero-first-screen-max`
(900px, the brief), and taller when the content needs it. Server-rendered;
the cat is an island (`/client/NewsstandCat.island.js`). Only
`apps/landing` uses it.

## Design

- `design/landing/README.md`, "Not built as drawn": the boards
  (`design/landing/LandingEn.dc.html`, `LandingZh`, `LandingJa`) draw a
  square lighthouse picture beside the copy; the owner replaced it on
  2026-12-12 with the scene ("沉浸式": the lighthouse and the sea in the
  background, seen from 45 degrees above, with the island, the newsstand,
  the gull and the cat) and approved the picture this is built from. The
  copy is the boards'.
- `LANDING_HERO` (`--landing-hero-*`) in `src/tokens/supplement.ts`: the
  first screen's height and the compact masthead's (124px in one row,
  164px on a phone, measured), the tagline (22px italic `display`, `red`),
  the title (`clamp(46px, 7vw, 96px)`, weight 900, line 0.95, tracking
  −0.03em), the introduction (22px, line 1.6, at most 620px) and the
  copy's column (520px).
- `LANDING_SCENE` (`--landing-scene-*`): the island's box (58vw, at most
  820px, at the window's right; on phones 116vw, at most 600px, centred
  under the copy, the hero leaving its height free), the copy's share of
  the column beside it (46%), the sea's reach above the hero, the beam,
  the gull, the cat's sizes as shares of the island's box, the boat and
  the buoy, and the three lines of surf. `WAVE_EDGE` (`--wave-edge-*`):
  the wave the surf is cut with.
- The drawing (`scene.tsx`) is flat shapes with `ink` outlines in the view
  box's units, coloured by class from the theme's tokens: `tint` water with
  `sky` ripples, `sky` and `blue` shallows with `paper` surf, a `paper`
  island on a `solid` cliff, the tower `paper` with a `red` band and roof
  and the icon's delta, a `sun` lamp. The newspaper box is the front page's
  newsstand (the box with a rack of earlier editions the owner chose there
  on 2026-12-12): `red` top and header, `paper` body, a `sun` button. In
  the dark theme it is a night scene (ADR 0026, section 7).
- The beam is two wedges of `sun` on the water from the lamp, the west
  one under the title. In the dark theme it takes the footer beam's 55%
  (`--footer-beam-opacity`, the one translucent colour the design allows),
  so the title's light `ink` stays readable on it. The tagline sits on a
  `paper` label, because `red` on `sun` is too close; the outline button is
  filled `paper` for the same reason.
- Motion (owner, 2026-12-12), all inside `prefers-reduced-motion:
  no-preference`: the beam turns between -2.5 and 3.5 degrees about the
  lamp, 9 seconds there and back; Breaker (`Mascot`, `breaker`, `letter`)
  crosses the window from the right, wings beating (the flying drawing's
  wing shapes turn over at the shoulder, 0.5s a beat), and comes back from
  the left without the letter (`flying`, mirrored), one round in 32
  seconds; the boat and the buoy ride the swell; Delta is `NewsstandCat`
  as on the front page's newsstand (tail flick, one click wakes it, a
  double click sends it behind the box and back). At rest the gull hangs
  between the copy and the island.
- Two mascots in one picture is the owner's exception to "每幅插画最多一个
  吉祥物" (`design/system/components/Mascot/README.md`; ADR 0026, section
  12, amended).
- Layers: the sea, the drawing, the gull and the surf are one box under
  the page (`z-index: -1`; the hero makes no stacking context), so the
  masthead and the copy are above them. The cat is in a second box of the
  island's size and place above the page, which lets clicks through
  everywhere but on the cat.
- The sea ends in three waves (`sky`, `blue`, `paper`), not a rule.
- Chinese and Japanese follow their boards: the tagline is upright at
  `cjk-emphasis-weight`; the title is `clamp(40px, 5.8vw, 76px)` at line
  1.2 with `cjk-title-tracking`; the introduction 19px at line 1.75.

## Props

- `tagline`, `title`, `intro`: finished text in the page's language.
- `primary`, `secondary`: `{ href, label }`, the beat and the page's own
  "how a wave forms" section.
- `pictureLabel`: what the picture shows (the island, the lighthouse, the
  box, the cat), read out in its place.
- `gullLabel`: what the gull is, read out in its place. The cat itself is
  hidden from assistive technology (`NewsstandCat`); `pictureLabel` names it.

## States

- `default`: the board's English.
- `long`: a long title, introduction and button label.
- `zh`, `ja`: the approved Chinese and Japanese.

## Do not

- Do not move anything outside `prefers-reduced-motion: no-preference`.
- Do not give the hero a `z-index`, `isolation` or a transform: the sea
  would then lie over the masthead.
- Do not write the beat's address here; the page passes it.
- Do not put the masthead inside it: the masthead belongs outside `<main>`.
- Do not put text in the drawing: it has no language.
