# DeskList

## Purpose

A list on the desk (#140): the summary providers in the order they are
tried, the topics a search found with their actions, a topic's recent
corrections, the scan log. Used by the desk page's tabs
(`apps/web/src/core/pages/desk-tabs.tsx`).

## Design

- `design/boards/Admin2.dc.html` (board 24): the providers (a place, a
  name, the model, a state), the Topics tab's found topic with its four
  actions, "Recent actions", and the Scans tab (a time, "Done" in a frame,
  a line).
- `design/system/components/DeskTabs/README.md`: actions are at least 44px
  (secondary `Button`).
- Tokens: `space-1` to `space-7`, `rule-thin`, `hair`, `ink`, `ink-2`,
  `type-small-size`.

## Props

- `label`: the list's accessible name.
- `ordered`: a numbered list.
- `items`: each with `id`, and any of `lead` (a time or a place), `title`
  (with its `lang`), `badge`, `lines`, `actions` (links), finished text.

## States

- `default`: the scan log, a badge on each.
- `providers`: an ordered list with a working badge.
- `topic`: a found topic with its four actions.
- `long`: a title and a line that wrap.

## Do not

- Put a form in an item: an action is a link to the step that holds it.
- Use it for public pages: it is the desk's.
