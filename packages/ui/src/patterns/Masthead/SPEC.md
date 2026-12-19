# Masthead

## Purpose

The newspaper masthead every public page opens with (#110): a row of tools
(the language menu and the theme switch the page passes), the One ink round
mark and the wordmark as one link to the front page, the navigation with
the current page marked, and a wave line with a sailboat riding it. Not an
island: the wave and the boat move by CSS alone. The desk does not use it.

The site's pages use its one-row form (`bar`): the wordmark, the navigation
and a subscribe link in one row, with no wave band, so the page's content
starts higher (front page redesign, owner, 2026-12-12).

## Design

- `design/system/components/Masthead/README.md`: the mark left of the
  wordmark, 0.84 of its size, 0.14em apart; the navigation at the end,
  aligned with the wordmark's foot; the current item bold with a 4px `red`
  line under it; the 3.5px `ink` sine wave of 60px periods drifting 240px
  left in 30 seconds; the boat crossing a wave every 2.5 seconds, ±3.5px
  and ±5°; on phones a 34px mark in its simplest drawing, a 38px wordmark
  on one line (the default name; a longer one wraps) and the navigation in a "Sections" disclosure; nothing moves
  under reduced motion.
- `design/boards/Front2.dc.html` and `design/boards/FrontMobile.dc.html`
  (boards 01 and 02; the other public boards to 23 repeat it): the tools
  row above, the wave's 44px band, the boat's drawing and its crossing time.
- `design/system/components/Icon/README.md`: the One ink mark, at the
  medium detail (the small one on phones). Its shapes are those of
  `apps/web/src/core/icon.ts`; `apps/web/src/core/icon.test.ts` compares
  them.
- Tokens: `masthead` (size, line, weight, tracking), `ink`, `paper`,
  `red`, `blue`, `tint`, `rule-heavy`, `rule-thin`, `rail`, `space-1` to
  `space-5`. The navigation's items have `space-2` each side where the
  boards draw 16px: with 16px the English navigation and the full-size
  wordmark do not fit on one 1280px line. Where they do not fit, the
  navigation goes to the line under the wordmark, still at the end. On a
  390px phone the 38px wordmark and the "Sections" button do not fit on one
  line either; the button goes to the line under it, at the end, and the
  wordmark keeps its size down to where the default name would not fit alone
  on one line; a longer name wraps at its size. From `src/tokens/supplement.ts`: `MASTHEAD` (`--masthead-*`),
  `--control-*`, `--icon-stroke` and the two-column breakpoint
  (`TWO_COLUMNS_FROM`), where the navigation unfolds.

## Props

- `home`: the front page in the page's language.
- `name`: the wordmark, the value of the `siteName` setting: "Breaker Delta"
  by default, at most 60 characters. It is not translated. A name too long
  for one line takes as many as it needs.
- `localName`: the site's name in the page's language beside the
  wordmark, in the same link (#147, board 35): `{ text: "浪尖" }` on Chinese
  pages, `{ text: "波頭", reading: "なみがしら" }` on Japanese ones, where the
  reading is set above it as ruby. At `--cjk-name-size` (0.45em) of the
  wordmark, at its foot; the reading at `label` size (the 13px minimum,
  where the board draws 11px) and weight 500. Where it does not fit beside
  the wordmark (the Japanese one on a 390px phone, its reading being wider
  than the name) it goes to the next line whole. English pages leave it out.
- `links`: each section's `href`, its `label` in the page's language, and
  `current` on the page's own one. Empty in a `bar` masthead (the docs
  site's), it draws no navigation and no divider before the tools.
- `navLabel`: the navigation's accessible name ("Main"), in the page's
  language.
- `sectionsLabel`: the phone disclosure's button ("Sections"), in the
  page's language.
- `heading`: the wordmark is the page's `<h1>`; the front page sets it,
  a page with a heading of its own leaves it out.
- `tagline`: one line under the wordmark saying what the site is, in the
  page's language (#66), so a first-time visitor can tell from the first
  screen. At `small` size in `--ink-2`, above the wave line. The front page
  sets it; other pages leave it out. Not on the design boards: added by the
  agent for #66, the owner approves it in that PR's review. Since #647 the
  front page's is a full sentence with the site's numbers (how often it
  reads, how many sources make a wave, when a call is checked), so it is
  kept to `--page-hero-measure` and may take two or three lines.
- `tools`: what goes in the row above the wordmark, at its end.
- `open`: starts the phone disclosure open. Only the catalog sets it.
- `compact`: the landing page's masthead (`design/landing/LandingEn.dc.html`,
  ADR 0026, #483). One row: the wordmark at
  `clamp(--masthead-wordmark-phone, --masthead-compact-fluid,
  --masthead-compact-max)` (the boards' `clamp(34px, 4.6vw, 60px)`; under 34px
  the phone wordmark's 38px is kept), then one box holding the navigation, a
  `rule-thin` rule half a control tall (the boards' 24px) and `tools`,
  `space-5` apart, all centred on the wordmark. The box wraps whole: where it
  does not fit beside the wordmark (960px to about 1050px, by language) it
  goes to the line under it, at the end. Below the
  two-column breakpoint the navigation folds into the disclosure, and the
  tools stay beside the wordmark with the disclosure after them (ADR 0026,
  section 8; not drawn on the boards); on a 390px phone they do not fit
  beside the 38px wordmark and go to the line under it, at the end, as the
  site's disclosure does. No wave line or boat under it (owner, 2026-12-14:
  the landing page's hero scene already holds the sea).
- `beats`: the beat menu beside the wordmark (`design/landing/BeatSite.dc.html`,
  ADR 0026 section 11, #491), on a beat's site whose `sisterBeats` setting
  names other beats: a `<details>` drop-down (`MENU_ATTRIBUTE`, like the
  language menu). `heading` ("Beats") heads the list and is the button's
  text when no beat is `current`; `label` is the button's accessible name
  ("Beat: AI and tech"); `links` are each beat's `href`, `name`, `line`
  and whether it is this site's (`current`: the button's text, marked
  `aria-current="true"` on `sun`, as the language menu marks its own); `all` is the "All beats" link under a
  `control-outline` rule; `open` starts it open (catalog only). The button
  is `sun` with `on-sun` text in a `control-outline` frame; the list is the
  `rail` wide at most (the board's 340px, never past the page's gutter),
  below the button and aligned to its start, with `shadow-clip` (the
  board's 5px hard shadow). From the two-column breakpoint it sits at the
  wordmark's foot, as on the board; on phones it wraps under the wordmark
  with the row (not drawn).

- `bar`: the site's one-row masthead (front page redesign, 2026-12). Not on
  the design boards: the owner approved it on 2026-12-12 from the mockups in
  the front page proposal, after finding the masthead took too much of the
  first screen. The `compact` row with the wordmark at
  `--masthead-wordmark-phone` on every width, with no wave band and no
  rule under it (owner, 2026-12-13: no rule between the site's sections). From the two-column breakpoint the box (the
  navigation, `tools` if any, `action`) sits at the row's end and wraps
  whole under the wordmark where it does not fit. Below it there is no
  "Sections" disclosure: the tools stay after the wordmark, and the
  navigation is a row on the next line that scrolls sideways when its
  labels do not fit (items at `control-min-height`, no scrollbar drawn),
  with `action` after it on the same line. `sectionsLabel` and `open` are
  unused. `tagline` stays under the row. The page it is on is a filled
  block (`paper` on `ink`), not a line under the word, and no rule stands
  between the navigation and the tools (owner, 2026-12-19).
- `edition`: what the date strip said, in the `bar` row after the wordmark
  (owner, 2026-12-19, from the front page mockup the owner chose, so the
  header is one row): `tag`, the edition's time on a `sun` tag turned as
  the strip's was (left out when the site has no edition yet), then `date`
  (a `<time>` with `dateTime`) and `line` in the small type, `ink-2`. It
  gives way first: its text is cut with an ellipsis when the row is full.
  With it the tools show their icons alone on every width (the language
  menu without its name, the search entry without its label, both still
  read out). Below the two-column breakpoint the wordmark has the first
  line, the edition and the tools share the second, and the navigation and
  the action the third.
- `action`: one link at the end of a `bar` or `compact` masthead's box,
  after the tools: `href` and `label` ("Subscribe"). `paper` text on `red`
  in a `control-outline` frame, `ink` on hover. The site points it at the
  footer's subscribe form and leaves it out when it sends no email.

## States

- `default`: English, the front page current.
- `current`: another item current, so the red line moves.
- `tagline`: the front page's masthead, with its wordmark as the heading
  and the line under it.
- `open`: the phone disclosure open, given as the starting prop since a
  click opens it.
- `tools`: the row above with the language menu and the theme switch.
- `long`: long labels, open, so the navigation's wrapping and the list's
  width are in the shots.
- `name`: a name of 60 characters, the setting's maximum, so its wrapping is
  in the shots.
- `zh`, `ja`: board 35's navigation in each language, with the site's
  name in that language beside the wordmark.
- `compact`, `compactOpen`, `compactZh`, `compactJa`: the landing page's
  masthead in English (closed and with the phone disclosure open), and in
  Chinese and Japanese with the local name, the tools in the row.
- `bar`, `barTagline`, `barLong`, `barZh`, `barJa`, `barBeats`: the one-row
  masthead with the subscribe action, as the front page's heading with its
  line, with long labels (the navigation's wrapping on wide screens and its
  scrolling on phones), in Chinese and Japanese, and with the beat menu.
- `barEdition`, `barEditionNone`, `barEditionZh`: the site's pages' row
  with the edition and the three tools; with no edition yet (no tag); in
  Chinese.
- `barNoLinks`: the docs site's one-row masthead (ADR 0028, amendment of
  2026-12-13): no navigation and no divider, only the wordmark and the
  tools, since the docs list their pages beside the text.
- `beats`, `beatsOpen`, `beatsLong`, `beatsNoneHere`, `beatsZh`, `beatsJa`:
  the beat menu closed, open with this site's beat marked and one other
  and "All beats", with a long name and line, with no beat marked (the
  button says "Beats"), and in Chinese and Japanese.

## Do not

- Put two mastheads on one page: the mark's clip has one id.
- Translate the wordmark: the Chinese and Japanese names go beside it, in
  `localName`.
- Move the wave or the boat with script, or keep them moving under reduced
  motion.
- Restyle it per page, or use it on the desk, which has its own top bar.
