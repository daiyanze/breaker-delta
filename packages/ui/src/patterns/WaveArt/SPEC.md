# WaveArt

## Purpose

A wave's own picture (ADR 0031, section 5): drawn by code where a news
image would stand and the wave has none, and under every news image so one
that fails to load leaves it showing. Used by `NewsImage` only. Not an
island.

## Design

- `design/system/components/WaveArt/README.md`: from ADR 0031 and the
  news image mockups (2026-12-13). Not on the boards.
- The lighthouse is the footer's level lighthouse (`LighthouseShape`,
  owner, 2026-12-13: one lighthouse across the site), painted by
  `Footer.css`.
- Tokens: the sky is `tint`; the sun `sun` in the light theme; the moon
  and stars `ink` in the dark theme (each transparent in the other
  theme); the rock `solid`; the four seas, far to near, `sky`, `blue`,
  `solid`, and `solid` with a `rule-thin` `sky` ripple on its crests.

## Props

- `seed`: the topic's slug; the same seed draws the same picture: the
  lighthouse's side and place, the sun or moon's, the stars, each sea's
  length and phase.
- `swell`: 0 (calm) to 1 (the roughest on the page), clamped; the crests
  grow and shorten with it.

## States

- `default`: a middling sea.
- `calm`, `rough`: swell 0 and 1.
- `other`: another seed.

## Do not

- Draw a second lighthouse: use `LighthouseShape`.
- Give it a name for assistive technology: it is decoration, and the
  frame's credit says it is our picture.
- Use a colour outside the tokens, or one that is the same in both themes
  for the sky: the day and the night must look different.
