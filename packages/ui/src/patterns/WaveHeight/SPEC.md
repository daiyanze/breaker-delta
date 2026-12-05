# WaveHeight

## Purpose

"How tall is a wave?" on the about page (#132), the section the footer's
"How wave height is scored" links to (`/about#height`): the parts of wave
height, each a name and what it counts, and a chart of the height halving
when nothing new comes in. A band of its own. Server-rendered, not an
island.

## Design

- Boards 09 (`design/boards/About2.dc.html`) and 10
  (`design/boards/About2Mobile.dc.html`), the band `#height`.
- Tokens: `clip-headline` for a part's name (the boards draw 24px at
  weight 800; the type scale gives that size to "潮汐表对照行里的标题", a
  comparison row's title, at weight 600); `body` for its sentence (the
  boards draw 20px, 19px on phones, a size the scale has no role for);
  `small` and `ink-2` for the line under the chart; `hair` and `rule-thin`
  between parts; `space-1`, `space-4`, `space-6`. The chart: `tint`,
  `blue`, `ink`, `ink-2`, `red`. From `src/tokens/supplement.ts`:
  `ABOUT.partName`, `ABOUT.partNamePhone` (the name's column) and
  `ABOUT.chart` (the chart's widest).
- Departure from the boards: their curve is a free Bézier whose marks do
  not halve (the 100 sits 56 units above the baseline where 200 sits 140).
  Here the curve is the exponential itself, drawn a point every 10 units,
  and each mark sits at its height: 140, 70 and 35 units up.
- The chart's time labels are 20 units and its heights 22 (the boards: 15
  and 20), so that at a phone's width they stay near the 13px the design
  system sets as the smallest type.
- No motion: the boards draw none here.

## Props

- `id`, `anchor`, `name`, `note`: the band's; `anchor` is `height`, which
  the footer links to.
- `parts`: `{ name, text }` for each part, in order, finished text.
- `chart`: `label`, the chart's accessible name; `first` and `second`, the
  time axis at one half-life and at two.
- `caption`: the line under the chart.

## States

- `default`: board 09's text, the half-life at the settings' default.
- `long`: a part name wider than its column, a long sentence and a long
  caption word.
- `zh`, `ja`: the site's Chinese and Japanese text.

## Do not

- Pass sample numbers as if they were a wave's: the chart's 200, 100 and
  50 are an illustration, drawn by the component.
- Colour a shape with an attribute or a literal.
