# DeskField

## Purpose

A field of a desk form (#140): its name above, the control across the
column, a help line under it. Used by the desk page's tabs
(`apps/web/src/core/pages/desk-tabs.tsx`): the Verdicts tab's outcome and
reason, the Topics tab's search, new name and echoes, the Corrections tab's
summary, action and note. It saves nothing: the page puts it in its form.

## Design

- `design/boards/Admin2.dc.html` (board 24): the Corrections tab's
  "Summary", "Action" and the note (`.in` for the note: up to the measure
  wide, 110px high), the Topics tab's "Find a topic", the Verdicts tab's
  "Why you overruled".
- `design/system/components/DeskTabs/README.md`: controls at least 44px
  (`control-min-height`); the field is DeskSetting's (thin `ink` frame,
  `paper`, `DESK.controlWeight`), at most `DESK.measure` wide.
- Tokens: `space-2`, `space-3`, `space-5`, `rule-thin`, `ink`, `ink-2`,
  `paper`, `radius-none`, `type-small-size`.

## Props

- `id`: the control's id; a choice's options are `<id>-<n>`.
- `label`: the field's name, finished text.
- `help`: a line under the control.
- `invalid`: the field was refused; `help` says why.
- `control`: `text`, `search`, `textarea`, `select`, `choice` (radios),
  `checks`, or `secret` (a key or password: a password field, never drawn
  back, not autocompleted; first-run setup's API key, #153), with its field
  name, value and options.

## States

- `default`: the correction note.
- `search`, `select`, `choice`, `checks`, `secret`: each other control.
- `invalid`: an empty note refused.
- `zh`, `ja`: the note in each language.

## Do not

- Put a settings value in it: a settings row is `DeskRow`.
- Pass a label as markup: it is text.
