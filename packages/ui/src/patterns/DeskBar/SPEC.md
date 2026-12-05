# DeskBar

## Purpose

The desk's top bar (#139): a dark band across the top of every desk page
with the name, "the desk", who is signed in, the in-page language switch,
sign-out where the sign-in method has one, and the link back to the site.
Used by the desk page (`apps/web/src/core/pages/desk.tsx`). Not an island:
the language switch is a drop-down (`MENU_ATTRIBUTE`, a `<details>`) whose
buttons post the language to the server, which remembers it.

## Design

- `design/boards/Admin2.dc.html` (board 24): `header.bar2`, `solid` behind
  the light paper, a row that wraps: the name (30px, weight 900, tracking
  -0.04em), "the desk" (22px italic) pushing the rest to the end, the
  account (15px), the globe button with the language's name, sign-out and
  the link back.
- `design/system/components/DeskTabs/README.md`: the desk switches
  English, Chinese and Japanese in the page and remembers the choice,
  unlike the public site.
- Tokens: `solid` behind, `paper` (light, through `color-scheme: light`
  on the header, as the footer's bar) for the text; `type-small` for the
  account; `control-min-height` for the button and links; `rule-thin` for
  the button's outline (`currentcolor`, the board's `#F2EFE4`); the list as
  the public language menu's (`paper`, `ink`, `tint` on hover, a
  `rule-heavy` `red` bar for the current one, half the `rail` wide);
  `content` and `page-gutter` for the row's width; `space-2` and `space-5`
  between the parts (the board's 6px and 24px). From
  `src/tokens/supplement.ts`: `DESK.barHeight`, `wordmarkSize`,
  `wordmarkWeight`, `wordmarkTracking`, `subSize`.
- In Chinese and Japanese "the desk" is weight 500, not italic (#147).

## Props

- `name`: the name, "Breaker Delta".
- `sub`: "the desk", finished text in the page's language.
- `signedIn`: the finished sentence naming the account.
- `language`: the switch's accessible `label`, the form's `action` and
  `field`, and each language's `lang`, own `name` and whether it is
  `current`.
- `signOut`: the sign-out form's `action` and `label`; left out when the
  sign-in method has no sign-out.
- `back`: the link back to the site, `href` and `label`.
- `open`: the language list starts open; only the catalog sets it.

## States

- `default`: board 24's bar in English, with sign-out.
- `no-sign-out`: a method without sign-out (this machine only).
- `open`: the language list open, a starting prop since a click opens it.
- `long`: an account longer than a phone's row, the list open.
- `zh`, `ja`: the bar in each language.

## Do not

- Translate a language's name: each is the language's own.
- Switch the language in place with script, or link to a page per
  language: the desk is one page and the server remembers the choice.
- Put a second `header` or a navigation of the public site in it.
- Give it a light background: it is dark in both themes.
