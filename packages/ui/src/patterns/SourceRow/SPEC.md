# SourceRow

## Purpose

One source group on the sources page (#136): its tile and name, a link to
the group's own page, the line under the name, its echoes over the last 14
days as a bar with the number beside it, and its status as text. Rows come
in a `SourceList`, which sets each bar's length. Not an island.

## Design

- `design/system/components/SourceRow/README.md`; boards 15
  (`design/boards/Sources2.dc.html`) and 16
  (`design/boards/Sources2Mobile.dc.html`).
- Tokens: `ink`, `ink-2`, `blue`, `hair`, `red`, `space-3`, `space-5`, the
  `small` type style. From `src/tokens/supplement.ts`: `SOURCES` (the bar's
  12px, the name's 19px, the three columns), `SOURCE_TILE.size` (the line
  under the name starts where the name does).
- The tile is `SourceTile`: solid for a first-hand group, outlined for a
  relaying one (README).
- Departures from the boards, where the README differs (the issue: follow
  the design system):
  - The boards draw today's echoes over the bar ("38 echoes today"), a
    "Last scan" column and a dot with "Reporting" or "Late, missed 14:00".
    The README asks for the last 14 days' echoes with the number beside the
    bar, and a status in words: Healthy, Slow, Failing since 11:00, Paused.
    The row follows the README and has no "Last scan" column; the page says
    since when a problem began in the status itself.
  - A slow group is `red` too, with the time it began: the README sets "the
    two kinds of problem" in `red` and says when each began.
  - Gaps off the spacing scale take the nearest token (boards: 10px and
    28px).

## Props

- `href`: the group's own page. `name`: as stored.
- `description`: the line under the name, with its language.
- `tile`: `fill`, `kind` and `label` of the `SourceTile`.
- `count`: the number beside the bar, finished text ("456 echoes").
- `share`: the bar's length in percent of the longest in the list, rounded
  and kept within 0 to 100 (`barShare`).
- `status`: the text, and `problem`, which sets it in `red` and bold.

All text is finished text in the page's language, except `name` and
`description`, which are the group's own.

## States

- `healthy`, `slow`, `failing`, `paused`: one per status of the README.
- `not-scanned`: a group set up but not scanned yet, with an empty bar.
- `long`: a long name and line, a five-digit count, a full bar and a status
  with its date.
- `zh`, `ja`: each language's own text.

## Do not

- Show the bar without its number, or a status by colour alone: the README
  says both are text.
- Scale a bar by anything but the longest in its own list (README, "宽度按本组最大值等比").
- Put a model-written name in the row: the name is the group's, from code
  (invariant 2).
