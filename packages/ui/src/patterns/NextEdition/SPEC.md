# NextEdition

## Purpose

The edition that is not out yet, at the right end of the newsstand's row
(#116): the time of the next run and a countdown to it. A tied bundle on
desktop, a dashed ghost paper on phones. An island for the countdown:
`/client/NextEdition.island.js`.

## Design

- `design/system/components/Newsstand/README.md` ("下一版：最右侧一捆未拆的
  报纸…手机上是一份虚线框的幽灵报纸"); `design/system/components/EditionPaper/README.md`
  ("2px `ink-2` 虚线框、无底色无投影，写时间和倒计时，不可点");
  `design/system/README.md` ("报纸捆上的倒计时目前是示例文字，实现时是真实倒计时");
  boards 01 (`design/boards/Front2.dc.html`) and 02
  (`design/boards/FrontMobile.dc.html`).
- Ghost: `rule-dashed` (2px, its usage; board 02 draws 1.5), `ink-2`, the
  size of a small paper. Bundle: `paper`, folds in `hair`, strings in `red`,
  the label on `sun` with `on-sun`, at `label` size (its usage; board 01
  draws 14px). The bundle grows with its label, so a long countdown or
  another language fits.
- The time and the countdown are set apart by a gap, not board 01's comma.
- The sizes are `NEWSSTAND` and `EDITION_PAPER` in `src/tokens/supplement.ts`.

## Props

- `name`: what it is, finished text, read out and not shown.
- `at`: when the next run starts; `time`: the same as the site's local time.
- `inMinutes`, `inHours`, `inHoursMinutes`, `due`: the countdown's words in
  the page's language, `{hours}` and `{minutes}` left in.
- `now`: a fixed clock for the catalog. Pages leave it out: the server then
  writes the time alone, and the browser counts by its own clock.

## States

- `default`: 31 minutes to go.
- `hours`: nearly a day to go, the longest words.
- `due`: the time has come.
- `zh`, `ja`: nearly a day to go in each language.

## Do not

- Make it a link: there is nothing to open yet.
- Count from an interval: `at` is the contract's next run.
- Animate it.
