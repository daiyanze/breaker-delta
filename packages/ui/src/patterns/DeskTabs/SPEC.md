# DeskTabs

## Purpose

The desk's tabs and their panels (#139): a row of tabs and one panel per
tab, each panel opening with its title and a sentence beside it; the page
passes what follows. Used by the desk page
(`apps/web/src/core/pages/desk.tsx`). The row is an island
(`DeskTabs.island.tsx`, `/client/DeskTabs.island.js`) that switches tabs
in place; each tab is also a link to the desk with that tab open, so the
row works without scripts. The panels are drawn on the server.

## Design

- `design/system/components/DeskTabs/README.md`: the open tab `ink` with
  `paper` text, a 4px `ink` line under the row (`rule-heavy`). Its
  preview: tabs 52px high, 20px at the sides (`control-padding`), weight
  600 (`type-button-weight`), the others `ink-2`.
- `design/boards/Admin2.dc.html` (board 24): five tabs, Settings,
  Verdicts, Topics, Corrections, Scans (Verdicts went, ADR 0033); a panel at most 980px wide, its
  title the `.sec` heading (the `section` style, `phone-section-size` on
  phones) with its sentence (`type-small`, `ink-2`) beside it, baselines
  level, wrapping.
- A tab's 52px is `control-min-height` with `space-1` above and below.
  From `src/tokens/supplement.ts`: `DESK.measure`.
- Spacing: `space-6` above the row, between the row and a panel and
  inside a panel where the board has 28px; `space-8` (72px) below;
  `space-2` and `space-5` between a title and its sentence (the board's
  8px and 24px).
- The README names a sixth tab, Mail (board 49); it is #156's and not
  built here: the tabs are what the page passes.

## Props

- `label`: the row's accessible name, "Desk".
- `tabs`: each tab's `id`, `label`, `href` (the desk with it open), the
  panel's `title` and `note`, and its `content`. Finished text in the
  page's language.
- `selected`: the open tab's `id`; the first when it names none.

## States

- `default`: board 24's five tabs, Settings open.
- `topics`: the third tab open, a starting prop since a click opens it.
- `long`: long names that wrap the row, and a long title that stacks with
  its sentence.
- `zh`, `ja`: the tabs and panels in each language.

## Do not

- Build a tab's URL here: the page passes each `href`.
- Show more than one panel, or draw a panel without its tab.
- Put a second row of tabs inside a panel.
- Add the Mail tab here: the page adds it as one more tab (#156).
