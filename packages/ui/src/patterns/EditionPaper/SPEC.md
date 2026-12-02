# EditionPaper

## Purpose

One run as a small newspaper: its time, three bars and how many waves were
up. A link that opens the front page of that run. Used in the `Newsstand`
row (#116); the Back issues drawer (#117) draws the same papers.

## Design

- `design/system/components/EditionPaper/README.md`;
  `design/system/components/Newsstand/README.md` ("手机上小报缩到 56×84");
  boards 01 (`design/boards/Front2.dc.html`) and 02
  (`design/boards/FrontMobile.dc.html`).
- A bar is the wave's height ÷ 2 in percent of the paper's inside. The first
  is `red` when the tallest wave formed on the run's day, else the paper's
  text colour.
- `paper`, `ink`, `shadow-paper`, `radius-none`; selected `sun`, `on-sun`,
  `shadow-picked`. The time in `display` with the
  `wave-number` tracking (on phones "00:00" runs into the border without it); the count in
  `label`.
- Sizes, the lift and the turn are `EDITION_PAPER` (`--edition-paper-*`) in
  `src/tokens/supplement.ts`: 68 × 92 on desktop (board 01; the README gives
  no desktop size and the two previews draw 78 × 100 and 64 × 92), 56 × 84
  on phones.
- On the selected paper the red bar is the light theme's `red` in both
  themes: `sun` does not change with the theme, and the dark `red` on it is
  1.6:1 (the light one 3.2:1).
- The README's "槽位不够时报纸互相压住" (papers press on each other when slots
  run short) is not followed: #116 and the Newsstand README say they never
  overlap.

## Props

- `href`: the front page of the run.
- `label`: what the link does, finished text ("Open the 14:00 edition, 16
  up"); it holds the visible time and count.
- `time`, `up`: the run's local time and the waves up, finished text.
- `heights`: the run's tallest waves, tallest first; the first three are
  drawn. Fewer waves, fewer bars.
- `formed`: the tallest wave formed on the run's day.
- `current`: the edition the page shows (`aria-current`).

## States

- `default`, `picked`: an edition, and the selected one.
- `formed`, `pickedFormed`: the same with a red first bar.
- `one`: one short wave.
- `none`: a run with nothing up.

## Do not

- Draw a run that did not finish with it: that slot stays empty (#117).
- Give it a height from anything but the run's own waves.
- Scale it, or narrow it on the stand: a row with no room shows fewer
  papers. Only a row that holds a set number (the Back issues drawer, five
  on phones, #117) narrows it, by its side padding (down to `rule-thin`), so
  its time keeps its room; measured at 320 wide in the PR of #117.
