# BackIssues

## Purpose

The Earlier pile at the newsstand's left end and the Back issues drawer it
opens (#117): a row of days, and under it one place per run of the day
shown, the printed ones as `EditionPaper`s. Used by `Newsstand` only. The
Close button is an island (`/client/BackIssues.island.js`); the rest is
plain markup.

## Design

- `design/system/components/Newsstand/README.md` ("Earlier 一摞", "Back
  issues 抽屉"); boards 01 (`design/boards/Front2.dc.html`) and 02
  (`design/boards/FrontMobile.dc.html`).
- A `<details>`: the pile is its `<summary>`, so it opens and shuts without
  JavaScript, from the pointer and the keyboard, and its expanded state is
  read out. A day is a link, the same page with `?day=` (the page's
  choice, see `apps/web/src/core/pages/newsstand.tsx`).
- Opening and shutting are animated: the grid row of `::details-content`
  goes from `0fr` to `1fr` and back, its content drawn until shut
  (`content-visibility` with `allow-discrete`); the sheets of the pile fan
  out. Under reduced motion neither moves. A browser without
  `::details-content` opens and shuts at once.
- The Close button (a secondary `Button`) and Escape close the drawer and
  give the focus back to the pile. Escape counts with the focus in the
  drawer, on the pile or on nothing. With scripting off the button is not
  shown.
- Papers are `EditionPaper`s, drawn as on the stand. A run still to come is
  the board's dashed paper (`rule-dashed`, `ink-2`) saying "not yet"; a run
  that did not finish is an empty place, its time alone in `ink-2`, why read
  out ("留空位").
- Five to a row on phones (the issue, board 02); on desktop as many as fit,
  twelve at most (board 01). Where five papers are wider than the row (320
  wide), a paper narrows by its side padding, not its time.
- The days are `Filters` (the board's `.chips` are the same shape). The
  heading's size and weight are the board's (no token names the role);
  card padding `space-4` and `space-5` ("卡片内边距").
- Sizes: `BACK_ISSUES` (`--back-issues-*`) in `src/tokens/supplement.ts`.
  On phones the open pile fans less than the board, so it lies on no paper.
- The board's note says "one per hour" and "The newest 12 are also on the
  stand above": neither holds at every run interval and width, so the note
  says neither.

## Props

- `pile`: "Earlier" and what the pile holds ("7 days"); with `current`, the
  edition the page shows is in the pile, not on the stand, and `note` is its
  time. Finished text.
- `name`: the drawer's heading; `listLabel`: what the list is; `note`: the
  line under it; `close`: the button's text. Finished text.
- `days`: the row's name and its days as `Filters` items, the day shown
  current.
- `issues`: the day's runs in order: `printed` (an `EditionPaper`'s props),
  `later` or `missed` (time and text).
- `open`: starts open.

## States

- `default`: closed, the pile alone.
- `open`: today open, with the missed 03:00 and the runs still to come.
- `earlier`: an earlier day open, every run printed.
- `picked`: the edition shown is in the pile: the top sheet is `sun`.
- `zh`, `ja`: open, in each language.

## Do not

- Draw a run that did not finish as a paper, or leave its place out.
- Fetch a day's list in the browser: a day is a URL.
- Restyle `EditionPaper` here: only the room around it.
