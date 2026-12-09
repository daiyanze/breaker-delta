# DeskBar

## Purpose

The desk's top bar (#139): a dark band across the top of every desk page
with the name, "the desk", who is signed in, the in-page language switch,
the theme switch (#454), sign-out where the sign-in method has one, and the
link back to the site.
Used by the desk page and the sign-in page (`apps/web/src/core/pages/desk.tsx`;
board 45 draws the sign-in page's bar with only the name, "Breaker Delta,
the desk", and the language switch; the theme switch is added there too).
Not an island itself, but the host of one: the language switch is a
drop-down (`MENU_ATTRIBUTE`, a `<details>`) whose buttons post the language
to the server, which remembers it; the theme switch is the `ThemeSwitch`
island the page passes as `theme`, the public site's, so it stores the
choice under the same `THEME_KEY` and one choice holds on the desk and the
site. `Document`'s theme script applies it before first paint on both.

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
- The theme switch (#454): boards 24 and 45 draw none; it sits right
  after the language switch, as on the site's strip, and keeps
  `ThemeSwitch`'s square and icon. Its outline and icon take
  `currentcolor` (the light `paper`) instead of `ink`, as the language
  button's, since `ink` would vanish on `solid`; on hover it inverts to
  light `paper` behind an `ink` icon, as every button. The bar stays
  `solid` with light text in both themes.
- In Chinese and Japanese "the desk" is weight 500, not italic (#147).
- `design/boards/DeskSignin2.dc.html` (board 45): the sign-in page's bar,
  the name and the language switch. The board draws a lighthouse mark
  before the name and a labelled `<select>`; this bar keeps board 24's
  drop-down (the same switch on every desk page), without the globe
  (`plain`) as board 45 draws no icon, and no mark, as on board 24.

## Props

- `name`: the name, "Breaker Delta"; on the sign-in page the whole
  "Breaker Delta, the desk" in the page's language.
- `sub`: "the desk", finished text in the page's language; left out on the
  sign-in page.
- `signedIn`: the finished sentence naming the account; left out where
  nobody is signed in yet.
- `language`: the switch's accessible `label`, the form's `action` and
  `field`, and each language's `lang`, own `name` and whether it is
  `current`.
- `theme`: the theme switch, a `ThemeSwitch` with the page's names for
  it; left out, the bar has none.
- `signOut`: the sign-out form's `action` and `label`; left out when the
  sign-in method has no sign-out.
- `back`: the link back to the site, `href` and `label`; left out on the
  sign-in page.
- `plain`: leaves out the globe before the language's name (the sign-in
  page, board 45).
- `open`: the language list starts open; only the catalog sets it.

## States

Every state has the theme switch, in the state's language.

- `default`: board 24's bar in English, with sign-out.
- `no-sign-out`: a method without sign-out (this machine only).
- `open`: the language list open, a starting prop since a click opens it.
- `sign-in`: board 45's bar on the sign-in page (#152): the whole name,
  pushing the switches to the end, no globe, and nothing else.
- `long`: an account longer than a phone's row, the list open.
- `zh`, `ja`: the bar in each language.

## Do not

- Translate a language's name: each is the language's own.
- Read or store the theme here, or give the theme switch its own key:
  it is `ThemeSwitch`'s, shared with the site.
- Switch the language in place with script, or link to a page per
  language: the desk is one page and the server remembers the choice.
- Put a second `header` or a navigation of the public site in it.
- Give it a light background: it is dark in both themes.
