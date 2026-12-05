# DeskRow

## Purpose

One settings row of the desk's Settings tab (#140): the setting's name on
the left, its controls and unit on the right, on one line of 44px, and
what the setting does under the line. Used by the desk page's Settings tab
(`apps/web/src/core/pages/desk-tabs.tsx`) for the run settings, each
source group's switch and minimum interval, and the site languages. It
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
- Tokens: `space-1` to `space-5`, `rule-thin`, `hair`, `ink`, `ink-2`,
  `paper`, `radius-none`, `rail`, `type-small-size`.

## Props

- `id`: the row's key; its controls are `<id>-<n>`, its name `<id>-name`.
- `label`: the setting's name, finished text.
- `unit`: what the number counts, finished text.
- `fixed`: a value shown that cannot change.
- `help`: what the setting does, or why the value was refused.
- `controls`: a number, a select, a switch or named checks, each with its
  field name and value.

## States

- `default`: a number with its unit and help.
- `select`: the scan interval, a select.
- `group`, `group-off`: a source group on, and one off with a long name.
- `languages`: the fixed English and the checks.
- `invalid`: a refused number and the reason.
- `zh`, `ja`: the row in each language.

## Do not

- Put a sentence inside the line: it takes the row past 44px.
- Use it outside a settings group, or for a long text field (`DeskField`).
