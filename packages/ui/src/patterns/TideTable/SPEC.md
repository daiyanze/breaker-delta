# TideTable

## Purpose

The front page's tide table (#121): a picture of the day, when waves
formed, hour by hour. A 24-hour chart of a sea surface that swells at each
wave's formation hour, and under it a list of the same waves, each a link
to its topic page. The chart is one image with a summary for a screen
reader; the list is the text it reads. The page puts it in a wide `Band`
named "Tide table".

The table itself is rendered on the server and its one motion is CSS. One
small island sits in it, `TideTip.island.tsx` (front page redesign,
2026-12): pointing at a dot, or pointing at or focusing a wave in the
list, marks that dot and its waves in the list and shows a note over the
dot with their time, title and height. A click on a dot follows its
wave's link; with several waves behind the dot it moves focus to the
first of them in the list. The island reads the table's own markup
(`data-mark` on each dot's group and each list item) and takes no props.
With JavaScript off nothing is missing: the list holds every wave.

## Design

- `design/boards/Front2.dc.html` and `design/boards/FrontMobile.dc.html`
  (boards 01 and 02), the "Tide table" band.
- `design/system/README.md`, "数据驱动的规则": each wave formed today adds
  a bell-shaped swell at its formation hour, and the sum is scaled to its
  highest point (`surface.ts`, with board 01's numbers). "图和动效清单":
  the surface rises from the waterline once, over 1.2 seconds; still with
  reduced motion. "版式": no horizontal scrollbar anywhere.
- `design/boards/Quiet2.dc.html` (board 19): the band is left out with
  fewer than two new waves. The page decides that, not this component.
- Colours `tint` (the sea), `blue` (the surface), `red` (a wave's dot and
  time), `ink`, `ink-2`, `paper`, `hair`. Type `kicker`, `body`, `small`,
  `label`, `clip-headline`. Lines `rule-thin`, `rule-dashed`. From
  `src/tokens/supplement.ts`: the chart's height, the surface's stroke and
  the dot's radius (`TIDE`, `--tide-*`).
- Waves formed within half an hour of each other (`MARK_HOURS`; one
  run's waves form minutes apart) share one dot, at the mean of their
  hours, with one label: the highest height and how many more ("71 +3").
  Otherwise their dots sit on each other and their heights print over one
  another. The list still holds every wave.
- The note over a dot and the marks (owner, 2026-12-12: "the tide table
  has no pointer interaction"; not on the boards): `paper` with an `ink`
  hairline, `small` type, above the dot, opening inward in the first and
  last quarter of the day so it stays inside the chart. The marked dot is
  half as large again with an `ink` ring; the marked waves' titles are
  underlined and their heights `red`. The list has up to three columns,
  each at least `rail` wide, which a wide band has room for.
- Where the boards and the design system differ: board 01 puts the chart
  in a box that scrolls sideways under 620px; the chart here fits any
  width instead, its sea stretched across and its type kept at size.

## Props

- `waves`: each wave formed today, in any order: its topic page's `href`,
  the `hour` of the day it formed (0 to 24, in the site's time zone) and
  the same as `at` (`HH:MM`), its `title` and the title's `lang`, and its
  `height` now, from `@bd/core`.
- `now`: the edition's hour of the day; the surface ends there.
- `summary`: the chart's one-line summary, in the page's language.
- `nowLabel`, `laterLabel`: the labels over `now` and over the rest of the
  day, in the page's language.
- `highWaterLabel`: high water's label, given its time (`HH:MM`).
- `axis`: optional, for a range that is not one day from midnight (the
  page's "24 hours" and "7 days"; owner, 2026-12-13). The chart is always
  24 units wide; the page places each wave's `hour` on that scale, and
  `axis` says what the scale reads as: `ticks` (where, and whether long),
  `labels` (where and what; a `minor` one shows from `TWO_COLUMNS_FROM`
  only) and `time` (the time a chart hour stands for, for high water's
  label). A wave's `at` is then whatever the page writes ("11/13 08:00").
  Left out: a tick an hour and a clock time every three hours.

## States

- `default`: five waves, 08:00 to 14:00, at 14:00 (board 01).
- `week`: with an `axis`, the last 7 days: a date at each midnight, the
  edition at the right edge.
- `two`: the fewest the page shows, two waves at 09:00.
- `late`: at 23:00, too late in the day for "still to come".
- `long`: titles that wrap in the list.
- `crowded`: four waves within minutes of 04:00 (one run's), which share
  one dot labelled "71 +3", between two single waves.
- `zh`, `ja`: titles and labels in each language; CJK labels lose the
  italic (board 35).

## Do not

- Pass a wave the page would not show (one not formed in the range), or decide
  here whether the band appears: the page leaves it out under two waves.
- Compute a height, a rank or whether a topic is a wave: they come from
  `@bd/core` through the read contracts (invariant 1).
- Put the chart in a box that scrolls sideways, or scale it so its type
  falls under 13px.
- Give the island text of its own or props: the note copies the list, so
  the page sends nothing twice and the two cannot disagree.
- Make the chart's dots or labels the only way to reach a wave: the list
  holds every one.
