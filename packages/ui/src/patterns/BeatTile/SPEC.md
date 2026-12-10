# BeatTile

## Purpose

A small card in the landing page's beat directory (ADR 0026, section 3;
#485), in the row under the big `BeatCard`: another live beat (none
today), or the card that invites a reader to run a beat of their own.
Server-rendered. Only `apps/landing` uses it.

## Design

- `design/landing/LandingEn.dc.html`, `LandingZh.dc.html`,
  `LandingJa.dc.html`: the row of small cards in the "Beats" section. The
  boards' "In preparation" cards are not drawn: there is no card for a
  beat that is not live (owner, 2026-12-09).
- `BEAT_CARD` in `src/tokens/supplement.ts`: the name (28px, line 1.2),
  at the `headline-2` weight; the link at the `label` weight.
- Tokens: `control-outline` in `ink` for the frame, dashed for the "your
  own beat" card as on the boards; `sun` behind the "Live" mark; `label`
  type for it; `space-5` padding (the board's 24px).

## Props

Finished strings in the page's language.

- `name`, `line`: the beat's, or the "your own beat" card's.
- `link`: where the card goes and its label.
- `live`: the mark above the name ("Live"), for a live beat.
- `own`: the "your own beat" card: a dashed frame and no mark.

## States

- `beat`: another live beat, a catalog sample (there is one live beat
  today).
- `own`: the "your own beat" card in English.
- `long`: a long name, line and link label, for wrapping.
- `zh`, `ja`: the "your own beat" card in Chinese and Japanese.

## Do not

- Do not use it for a beat that is not live.
- Do not write a beat's address here; the page passes it.
