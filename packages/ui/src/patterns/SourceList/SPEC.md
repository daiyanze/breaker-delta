# SourceList

## Purpose

One of the sources page's two groups (#136): first-hand groups ("Where
stories start") or relaying ones ("Where they spread"), each a `Band` with
a `SourceRow` per source group. It sets each row's bar: the group's echoes
against the most any group in this list has. Not an island.

## Design

- `design/system/components/SourceRow/README.md` ("分成「首发来源」和「转载来源」两组",
  the bar "宽度按本组最大值等比"); boards 15 (`design/boards/Sources2.dc.html`)
  and 16 (`design/boards/Sources2Mobile.dc.html`).
- Tokens: `hair`, `rule-thin`, `space-1`, `space-5`. The band is `Band`,
  the rows `SourceRow`.
- Departures from the boards:
  - The first band's heavy top rule (board 15, `border-top: 4px`) is not
    drawn: `Band` draws every band's rule the same.
  - A row's padding is `space-5` (boards: 20px).
  - The relaying band's note (a page's text, set where the page uses the
    component) says a relaying source "counts toward a wave", where board
    16 says "it becomes a wave": one source alone never makes a wave, which
    takes the threshold's count of independent sources.
  - "Show all 24 groups" and "Run your own with different sources" are left
    out: the read contract gives every group, so there is nothing to show
    more of, and the about page that link goes to is not built.

## Props

- `id`, `name`, `note`: the band's.
- `rows`: each a `SourceRow`'s props with `echoes` (the group's echoes over
  the last 14 days, a number) in place of `share`. In the order to show
  them.

## States

- `first-hand`: board 15's first group, one slow.
- `relaying`: the second group, one failing and one paused.
- `not-scanned`: no group has an echo yet: every bar empty, none full.
- `long`: a long band name, row name and line, a five-digit count.
- `zh`, `ja`: each language's own text.

## Do not

- Mix first-hand and relaying groups in one list: the bars compare a list
  with itself.
- Hide a group that has no echoes: it is listed with an empty bar.
