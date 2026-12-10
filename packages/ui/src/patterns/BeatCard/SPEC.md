# BeatCard

## Purpose

The landing page's card for a live beat (ADR 0026, sections 3 and 4;
#485), in the "Beats" section: the beat's name, its line, its live
figures, the tallest wave now and the next two, a button into the beat,
and Delta napping on the card's top edge. Server-rendered, not an island.
Only `apps/landing` uses it, inside a `Band`.

## Design

- `design/landing/LandingEn.dc.html`, `LandingZh.dc.html`,
  `LandingJa.dc.html`: the big card in the "Beats" section.
- `BEAT_CARD` in `src/tokens/supplement.ts` (`--beat-card-*`): the two
  columns (300px and 320px bases), Delta's place (150px wide, 36px from
  the right, 62px above the frame), the name's clamp (36px, 4vw, 52px;
  line 1.1; -0.03em), the line (19px), the figures (56px, line 0.8,
  -0.04em), the tallest wave (30px, line 1.05, -0.03em; Chinese and
  Japanese 26px, line 1.3), the next two (20px, line 1.3, weight 700; the
  type styles' heaviest weight in Chinese and Japanese) and their heights
  (30px). Sizes copy the boards; weights are the type styles' tokens
  (900 `headline-lead`, 600 `label`), but 700, which none has.
- The frame sits `catRise` (62px) down, so Delta stays inside the
  component's box; the boards leave 40px and let the cat reach 22px into
  the section's padding.
- The kicker ("Tallest wave right now") is the boards' 18px, line 1.3,
  italic and `red`, not the `kicker` style's 22px that `tokens.json` gives
  the line above the lead headline (owner, 2026-12-10, #528).
- The tallest wave's height among the figures is `red`, as the boards
  draw it and as the design system gives wave numbers (`accent`).
- Tokens: `control-outline` in `ink` with `shadow-clip` for the frame;
  `sun` behind the "Live" mark; `ink-2` for the figures' labels and the
  host; `red` for the kicker; `rule-thin` between the waves; `label` and
  `small` type for the small text.
- Spacing is the scale's nearest step: the board's 28px padding and gaps
  are `space-5`, its 48px column gap `space-7`.
- The two columns stack by wrapping when there is no room for both, as
  the board's flex values give.
- The figures are a `<dl>`, each label before its number in the markup and
  drawn under it, as the board shows. The waves are an `<ol>`, tallest
  first; the tallest has no height beside it, since it is a figure.
- The board's "Sample data" mark is not drawn: the page shows the beat's
  real board or nothing.

## Props

Finished strings in the page's language, numbers formatted by the page.

- `name`, `line`: the beat's, from the beat list.
- `live`: the mark ("Live").
- `href`, `open`, `host`: where the button goes, its label, and the host
  shown beside it.
- `figures`: the live figures in the board's order (waves up, new today,
  tallest wave); absent or empty, none are drawn. `accent` marks a wave
  height, drawn in `red`.
- `board`: `kicker`, `waves` (one to three, tallest first; a headline may
  carry its own `lang`, for a source's own headline) and `front` (the
  link to the whole front page). Absent, or with no waves, the right
  column is left out.
- `catLabel`: what Delta is, read out ("Delta the cat, napping").

## States

- `default`: three figures and three waves, English.
- `noBoard`: the beat's API did not answer: no figures, no waves, the
  rest of the card as usual (ADR 0026, section 4).
- `oneWave`: one wave up, so no rows under the tallest.
- `long`: a long name, line, host and headline, and a headline in another
  language than the page's, for wrapping.
- `zh`, `ja`: the boards' Chinese and Japanese, whose lead and rows differ.
- `noBoardZh`, `noBoardJa`: the card without figures or waves in Chinese
  and Japanese.

## Do not

- Do not write a figure or a headline into a page: they come from the
  beat's board (ADR 0026, section 4).
- Do not draw a card for a beat that is not live (owner, 2026-12-09).
- Do not put a second mascot on the card: one per illustration.
