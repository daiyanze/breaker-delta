# SourceHeader

## Purpose

The top of a source group's own page, `/sources/<group>` (#136): the
breadcrumb back to the sources page, the group's large tile and name as the
page's `h1`, a sentence about the group, and a row of figures, the group's
status among them in words. Not an island.

## Design

- Boards 22 (`design/boards/SourceDetail2.dc.html`) and 23
  (`design/boards/SourceDetail2Mobile.dc.html`); the status words from
  `design/system/components/SourceRow/README.md`.
- The title and the sentence are set as `PageHero` sets them, with the same
  `PAGE_HERO` values (boards 22 and 23 draw the same header as 15 and 16).
- Tokens: `ink`, `ink-2`, `red`, `rule-heavy`, `rule-thin`, `space-1` to
  `space-8`, the `small` type style. From `src/tokens/supplement.ts`:
  `PAGE_HERO`, `SOURCES` (the figures' size, weight, line and columns),
  `CONTROL` (the breadcrumb link's height). The tile is `SourceTile` at
  its `large` size.
- Departures from the boards:
  - The boards' figures are today's echoes, "2 in a wave of today's 9",
    waves this week and "14:00, last scan, reporting". The read contract
    gives only some of today's echoes, so "in a wave of today's" cannot be
    counted; the second figure is the 14-day count instead, as on the
    sources page. The status is the fourth figure's value in words (README:
    Healthy, Slow, Failing since…, Paused) with the last scan as its
    label, `red` when it is a problem.
  - A figure may wrap rather than stay on one line (`white-space: nowrap`
    on the boards), so a long one never widens a phone.
  - Gaps and padding off the spacing scale take the nearest token (boards:
    18px, 20px, 28px).
- The pointer's target (#141): the breadcrumb's home link (a short Chinese
  or Japanese word is narrower than a control) keeps its look and takes a
  hit area at least `control-min-height` each way, an `::after` inset by
  `--control-hit-inset` (`CONTROL.hitInset`).

## Props

- `breadcrumb`: the breadcrumb's name, read out.
- `home`: the sources page's link. `here`: the group's role, the last crumb.
- `name`: the group's name, as stored. `tile`: the `SourceTile`'s `fill`,
  `kind` and `label`.
- `text`: the sentence beside the name.
- `figures`: each a `value`, a `label` and `problem`, which sets the value
  in `red`.

All text is finished text in the page's language, except `name`.

## States

- `healthy`: a first-hand group reporting (board 22's layout).
- `failing`: a relaying group failing since 11:00, in `red`.
- `not-scanned`: a group set up but not scanned yet.
- `long`: a long crumb, name, sentence and figures.
- `zh`, `ja`: each language's own text.

## Do not

- Show a status by colour alone: its value says it.
- Put a second `h1` on the page: the name is the page's heading.
