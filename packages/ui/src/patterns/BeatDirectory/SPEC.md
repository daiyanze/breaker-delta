# BeatDirectory

## Purpose

The landing page's beat directory (ADR 0026, section 3; #485): the first
live beat's big `BeatCard`, then a row of `BeatTile`s, the other live
beats (none today) and the "your own beat" card. The page puts it in a
`Band` whose rail holds the section's name and note ("Beats").
Server-rendered. Only `apps/landing` uses it.

## Design

- `design/landing/LandingEn.dc.html`, `LandingZh.dc.html`,
  `LandingJa.dc.html`: the "Beats" section's right column.
- The row is three across where the cards fit and fewer where they do not,
  down to one: `repeat(auto-fill, minmax(min(100%, --beat-card-tile-min),
  1fr))`, 220px (`BEAT_CARD` in `src/tokens/supplement.ts`), in place of
  the boards' fixed three columns and their 760px breakpoint, which is
  not one of the design system's.
- Gaps are `space-6` (the boards' 32px).

## Props

- `card`: the big card's props (`BeatCard`).
- `tiles`: the small cards' props (`BeatTile`), in order; empty, no row.

## States

- `default`: the page today: one live beat with its board, and the "your
  own beat" card.
- `noBoard`: the beat's API did not answer.
- `twoBeats`: a second live beat in the row.
- `zh`, `ja`: in Chinese and Japanese.

## Do not

- Do not add a card for a beat that is not live (owner, 2026-12-09).
