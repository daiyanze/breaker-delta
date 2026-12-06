# DeskSetting

## Purpose

One settings row of the desk (#139): the setting's name on the left and a
select on the right, on one line 44px high, and under that line the
standing sentence and a help line that belongs to the option picked. An island (`DeskSetting.island.tsx`,
`/client/DeskSetting.island.js`) so the help line follows the option as
soon as it is picked, before anything is saved. Used by the desk page's
Settings tab for who can open the desk (`apps/web/src/core/pages/desk-tabs.tsx`).
It saves nothing: it holds no form.

## Design

- `design/system/components/DeskTabs/README.md`: a settings row has the
  name and a sentence on the left and the control on the right, aligned to
  the right; each row's content is 44px high (`control-min-height`). The
  sign-in method is an option of four, not fixed, and "界面上的说明文字随选项
  变化" (the help text changes with the option).
- `design/system/components/DeskTabs/preview.html`: the row
  (`.set`: 24px between the parts, `space-5`; 12px above and below,
  `space-3`; a `hair` line under it) and the select (thin `ink` outline,
  `paper` behind, `ink` text, 12px at the sides, 15px at weight 500:
  `type-small`, `DESK.controlWeight` from `src/tokens/supplement.ts`).
- `design/boards/Admin2.dc.html` (board 24): the name in bold, the help
  (`.sm`: `type-small`, `ink-2`) across the row under both parts. Since
  #140 the board's layout is followed: the name and the select share one
  line (`.DeskSetting-line`) whose content is `control-min-height`, so the
  row lines up with the run-settings rows (`DeskRow`) beside it, and the
  note and the help follow under the line.
- The left part takes the `rail`'s width before the two wrap; the select
  is never wider than the row.

## Props

- `id`: the select's element id; the help line's is `<id>-help`.
- `label`: the setting's name, the select's label.
- `note`: a sentence that stays whatever is picked.
- `options`: each option's `value`, `label` and `help`, finished text in
  the page's language.
- `value`: the option picked when the page is drawn; the first when no
  option has it.
- `name`: the field's name, for a page that puts the row in its form.

## States

- `default`: who can open the desk, this machine only picked.
- `proxy`: the last option picked, the longest name in the select.
- `no-note`: a row without the standing sentence.
- `zh`, `ja`: the row in each language.

## Do not

- Write the help into the note: a line that belongs to one option is that
  option's `help`.
- Save from the row with script: a page that saves puts it in a form.
- Use it for a setting whose control is not a select of named options.
