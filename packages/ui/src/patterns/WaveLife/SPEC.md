# WaveLife

## Purpose

"The life of a wave" (#126): one wave's height at every scan, with its
moments (forming, high water, new summaries, corrections, a withdrawal, a
merge, going flat) written over the chart in italics. Used on
`/topic/<slug>`, under the `TopicHeader`. Not an island: its motion is CSS.

- Two labels never cover each other. The width is 20 equal grid columns;
  the labels sit in blocks four columns wide, and `blocks` in `life.ts`
  never gives two blocks a common column. In a block each label is a
  paragraph of its own, and text wraps inside its block; the row grows with
  it, upwards, away from the plot. Nothing measures text, so this holds at
  every width, in every language and with any number of moments. A word
  wider than its block breaks rather than leave it. The site's labels have
  none that does: Chinese and Japanese ones break between a moment and its
  day, before the count of a merged one, around the word between its two
  days, and after the year of a date that has one.
- Moments of one block with the same text are one label that says how many
  and from when to when, so a block has at most one label per different
  text. Every moment keeps its own dot and its own line in the list.
- A dotted leader runs from a block down to each of its moments: straight
  down where the moment is under its block, at a slant where the block had
  to move left or the moment is past its right side. No leader enters the
  labels.
- Below the two-column breakpoint the labels are gone and the same moments
  are a list under the chart, each with its time.
- The text alternative: the plot is one image with a summary; the list
  holds every moment with its time (from the breakpoint it is clipped, not
  removed); a table, clipped at every width, holds the heights, a row a scan
  or, with more than 24, a row a day with its highest, lowest and last
  height. The labels are `aria-hidden`: the list says the same.
- The curve is a monotone cubic: between two scans it stays between their
  heights. More than 400 scans are thinned to at most 400, the highest and
  the lowest kept.

## Design

- `design/boards/Topic2.dc.html` (board 03) and
  `design/boards/Topic2Mobile.dc.html` (board 04), the chart under the
  strip; `design/system/README.md`, "颜色" and "中文和日文页面".
- Colours `tint` (the area), `blue` (the line), `ink`, `ink-2`, `red`,
  `paper`, `hair`. Type `small`, `label`. Lines `rule-thin`, `rule-dashed`,
  `--illustration-stroke`. From `src/tokens/supplement.ts`: `LIFE`
  (`--life-*`): the plot's heights, the axis and its ticks, the strokes,
  the dots, the labels' sizes, the motion. No token's usage names the labels' role
  (`kicker` is "只在头条使用"), so their 21px and 16px are the boards'.
- The area rises once and the line is uncovered from left to right once,
  when motion is allowed. With reduced motion both stand still.

Where this is not as the boards draw it:

- `red`: the boards draw the forming, the last dot and the last label in
  red. The design system keeps red for a wave formed today, so the forming
  (dot, line and label) and the last dot are red only then, and `ink`
  otherwise; every other label is `ink-2`.
- The labels stand over the plot, not inside it (board 03 has "five
  sources within five hours" and "nothing new, fading" under the line), so
  that no label covers the line either.
- A leader to every moment in place of board 03's one level line at high
  water.
- "five sources within five hours", "nothing new, fading" and "a sixth
  source joins" are not here: no annotation of the read contract says them.
- Board 03 puts the chart in a box that scrolls sideways under 860px, which
  the issue and the design system ("版式") rule out; the chart fits any
  width.
- Board 04 keeps its labels in the chart on phones; the issue asks for a
  list.
- Board 04's note under the chart is shorter than board 03's; here both are
  one sentence. It leaves out "hourly" and "halves every 48 hours": both
  are settings (`halfLifeHours` is 24 by default, not 48), and the
  half-life is not in the read contract.
- The plot's top on phones keeps board 03's proportion (20 of 256), where
  board 04 has 9.5 of 156. The ticks' labels are 30 under the waterline on
  phones too (board 04: 24). The curve starts 5.6% from each side at every
  width (board 04: 2% and 5%).
- Gaps no token has (28, 18, the note's -12 and -8) are the nearest spacing
  token.

## Props

- `id`, `name`: the heading, read out; the boards show none.
- `points`: `at` (ISO 8601) and the `height` `@bd/core` computed, oldest
  first. None, one, or thousands.
- `events`: the moments, oldest first: `at`, `what`, `day`, `time` as
  finished text, `formed` on the forming. One outside the points' time is
  inside the chart, level with the line's nearest end.
- `formedToday`: the wave formed today (red).
- `ticks`: `at`, `label`, and `phone` for the ones phones show. A label is
  centred on its tick, so the page gives phones only ticks far enough from
  each other and, for dates with a year, from the sides (`lifeTicks`).
- `label`: words a label from its text, count and first and last day.
- `summary`, `table`, `note`: finished text.

## States

- `default`: board 03's topic, seven moments.
- `formed`: formed today, six scans; red.
- `one`: one scan: a dot, no line.
- `no-events`: no moment: no labels and no list.
- `flat`: a topic that went flat.
- `crowded`: more than sixty moments, many within hours.
- `long`: sixty days of hourly scans, a label with a word wider than its
  block.
- `zh`, `ja`: each language's own text; the labels have a weight in place
  of the italic.

## Do not

- Put text in the plot: it is stretched.
- Pass a model-written text: every label is the site's own words.
- Compute a height, a peak or whether a topic is a wave here: they come
  from the read contracts (invariant 1).
- Place a label outside its block, or keep it on one line.
