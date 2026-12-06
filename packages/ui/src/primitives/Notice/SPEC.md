# Notice

## Purpose

A small double-ruled box, as a newspaper prints a notice, in two forms: the
ebb notice (#122), one wave that is going out, on the front page's "Fading
notices" section (`FadingNotices`); and the correction (#127), a red bold
title with the time and what changed, on the topic page (`WhatHappened`).
Not an island.

## Design

- `design/system/components/Notice/README.md`: a 1px `ink` frame with a
  second 1px outline 3px outside it, square corners; a `blue` ripple on top
  whose amplitude is height ÷ 200 × 16, at least 2, drifting slowly; the
  title; one italic obituary-style sentence; a bold last line with the
  height now and its 24-hour fall.
- `design/boards/Front2.dc.html` and `design/boards/FrontMobile.dc.html`
  (boards 01 and 02): the ripple on a 240 × 40 board, 40px tall on desktop
  and 32px on phones. It is scaled by the box's height only (a viewBox one
  period wide, `meet`), so a wide notice gets a longer line, not a taller
  one, and the amplitude keeps following the height.
- `design/system/README.md`: "启事波纹振幅" and "图和动效清单" (9 seconds a
  cycle), from `RIPPLE` in `src/tokens/supplement.ts`; the line width
  ("线宽 2 到 3px") from `ILLUSTRATION`. The design system README's
  `display` line and board 35 (`Cjk2.dc.html`): no italic in Chinese and
  Japanese, weight 500 instead (`CJK.emphasisWeight`, `--cjk-emphasis-weight`).
- Tokens: `ink`, `blue`, `red` (the title's hover underline), `rule-thin`,
  `space-1` to `space-6`, type `clip-headline` for the title on desktop
  (its usage in `tokens.json` names notices, 启事: size, weight and line
  height), `kicker` for the sentence's line height and italic style,
  `body` and `small`.
- The correction: the README's "更正" (a `red`, bold title, what changed, the
  original kept beside it) and `design/boards/Topic2.dc.html` (board 03). Its
  title is `clip-headline` on desktop and `body` on phones, as the ebb
  title's (its usage names 启事; board 03 draws 17px); its text is `body`.
- Board departures (the design system's tokens win): the title is 24px on
  desktop (`clip-headline`, board 01 has 22) and 17px on phones (`body`,
  board 02 has 18); the sentence is 17px on desktop (`body`, board 01 has
  18); the padding is 24px and 16px (`space-5`, `space-4`; the boards have
  20 and 14); the gap is 12px and 8px (`space-3`, `space-2`; the boards
  have 10).
- The pointer's target (#141): the title link is a block as wide as the heading,
  at least `control-min-height` high: padding of `--control-hit-pad`
  (`CONTROL.hitPad`) above and below, and the same as negative margin, so
  the lines do not move. Not an absolute `::after`, which stops the
  heading's `text-wrap` from balancing its lines.

## Props

- `title`: the topic's name and its language (`lang`), the page's
  language when a summary exists, else the source's own headline.
- `href`: the topic's page.
- `text`: the obituary-style sentence, finished, in the page's language.
- `now`: the bold last line, finished.
- `ripple`: the wave's height now, which sets the amplitude, and the
  ripple's accessible name.
- `correction`, in place of all of the above: `title` (with its time), `text`
  (what changed, in its own language) and `kept` (the original stands).
- `lang`, of the ebb notice: the language of its own text when it is not the
  page's. Only the catalog sets it (its `zh` and `ja` states); pages leave
  it out, since their text is in the page's language.

## States

- `default`: board 01's first notice.
- `low`: a height of 12, so the amplitude is the floor of 2.
- `tall`: a height of 196, near the scale's top: the tallest ripple.
- `long`: a long title that wraps over several lines.
- `zh`, `ja`: each language's own text, with `lang` set, so the sentence
  is upright at weight 500 on every catalog page.
- `correction`: board 03's correction. Its long, zh and ja texts are in
  `WhatHappened`'s `long`, `zh` and `ja` states.

## Do not

- Write the sentence in the component: the page fills the fixed pattern
  from data and its string tables.
- Use the obituary tone anywhere but the ebb notices (design system
  README, "讣告口吻只用在退潮启事上").
- Round the corners or drop the outline: the double rule is the notice.
- Animate the ripple for a reader who asks for reduced motion.
