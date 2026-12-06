# DeskRow

## Purpose

One settings row of the desk's Settings tab (#140): the setting's name on
the left, its controls and unit on the right, on one line of 44px, and
what the setting does under the line. Used by the desk page's Settings tab
(`apps/web/src/core/pages/desk-tabs.tsx`) for the run settings, each
source group's switch and minimum interval, the site languages, and the
visit counters (#155, board 48: an ID field and a switch). It
saves nothing: the page puts rows in its form.

## Design

- `design/system/components/DeskTabs/README.md`: name on the left, control
  on the right, aligned right; each row's content is 44px high
  (`control-min-height`). The issue (#140): rows in one settings group have
  the same content height (44px), so the help goes under the line.
- `design/boards/Admin2.dc.html` (board 24): the rows of the Settings tab,
  the name in bold, the unit after the number, the help in `.sm`
  (`type-small`, `ink-2`). The board's number field is 110px wide
  (`DESK.number`, `src/tokens/supplement.ts`) but 48px high with a 2px
  frame; DeskSetting's field (44px, thin frame, `DESK.controlWeight`) is
  followed so the rows share one height.
- `design/boards/Consent2.dc.html` (board 48): the desk's "Visit
  counters" rows, a tool's name and line, its ID field labelled before it,
  a switch "On" and whether it sets cookies.
- Tokens: `space-1` to `space-5`, `rule-thin`, `hair`, `ink`, `ink-2`,
  `paper`, `radius-none`, `rail`, `type-small-size`.
- The pointer's target (#141): a switch's label with no word beside it (the
  checkbox is `space-5` wide) keeps its look and takes a hit area at least
  `control-min-height` each way, an `::after` inset by `--control-hit-inset`
  (`CONTROL.hitInset`).

## Props

- `id`: the row's key; its controls are `<id>-<n>`, its name `<id>-name`.
- `label`: the setting's name, finished text.
- `unit`: what the number counts, finished text.
- `fixed`: a value shown that cannot change.
- `help`: what the setting does, or why the value was refused.
- `controls`: a number, a select, a switch (with an optional word beside
  it, "On"), a short text field with its own label (an ID), or named
  checks, each with its field name and value.

## States

- `default`: a number with its unit and help.
- `select`: the scan interval, a select.
- `group`, `group-off`: a source group on, and one off with a long name.
- `languages`: the fixed English and the checks.
- `counter`: a visit counter (board 48's "Visit counters"): its ID field
  with the label before it, the switch with "On", "No cookies" as the unit.
- `invalid`: a refused number and the reason.
- `zh`, `ja`: the row in each language.

## Do not

- Put a sentence inside the line: it takes the row past 44px.
- Use it outside a settings group, or for a long text field (`DeskField`).
