# DeskSetup

## Purpose

The content of the desk's first-run setup (#153): Delta the cat walking on
the left with a line under it and, beside it, the title, a sentence and the
four steps, each done, in progress or not started. Used by the desk page
the first time it is opened after an install
(`apps/web/src/core/pages/desk-setup.tsx`), under the desk's `DeskBar`. Not
an island: each step's controls are plain forms the page passes in.
`DeskSetupStatus` is a key test's outcome under a step's fields.

## Design

- `design/boards/DeskSetup2.dc.html` (board 46): the cat's rail and width,
  the steps' column, the title, the list between `ink` rules, each step's
  40px square (`ink` with a tick done, `sun` with the number now, outlined
  `ink-2` not yet), the state word over the step's name, the name in
  `ink-2` when not yet, the key test's line with its blue square, and the
  closing note.
- `design/system/components/Mascot/README.md`: Delta the cat, `walking`
  ("走路（尾巴竖直）"), the board's "walking with its tail straight up".
- `design/system/README.md`, "版式": one column on phones, two from the
  two-column breakpoint.
- Tokens: `headline-lead` for the title (`--cjk-title-*` in Chinese and
  Japanese), `ink-2` and `small` for the state word, the cat's line and the
  note; `sun` and `on-sun`, `ink` and `paper` for the squares; `blue` for a
  key that works, `red` with the warning icon (`--icon-size`,
  `--icon-stroke`) for one that does not; `space-2` to `space-8`.
- From `src/tokens/supplement.ts`: `DESK_SETUP` (`--desk-setup-*`), the
  rail (240px), the cat (220px), the column (760px), the square (40px) and
  a step name's 30px at 800 on a 1.15 line, as board 46 draws them; the
  title is the sign-in page's `DESK_SIGN_IN.title`; `PAGE_HERO.titlePhone`
  and `MASCOT_WIDTH.deltaWalking` on phones.
- Where this differs from the board: the board has no phone width, so on
  phones the cat walks above the steps, as on the sign-in page. A key that
  fails is drawn in `red` with the icon, as the sign-in page's failures
  are; the board draws only the key that works. The board's 72px, 20px,
  22px and 14px gaps are `space-8`, `space-5`, `space-5` and `space-4`.

## Props

- `title`: the page's one `h1`.
- `intro`: under it, in `ink-2`.
- `cat`: the line under the cat, small and `ink-2`.
- `catLabel`: what the drawing shows, read out; without it the drawing is
  hidden from assistive technology.
- `steps`: each step's `state` (`done`, `now`, `todo`), its state word
  (`status`), its name (`title`) and what goes under it (`children`): what
  was chosen, the step's form, or one sentence. The step in progress is
  `aria-current="step"`.
- `note`: last, small and `ink-2`.
- `DeskSetupStatus`: `ok` and the words; `role="status"` when the key
  works, `alert` when it does not.

## States

- `default`: the board's: step 1 done, step 2 in progress with a key that
  works, steps 3 and 4 not started.
- `failed`: step 2 with a key that failed the test.
- `sources`: steps 1 and 2 done, the sources in progress.
- `scanning`: steps 1 to 3 done, the first scan running.
- `zh`, `ja`: the board's state in each language.

## Do not

- Put a step's form inside the component: the page owns where it posts.
- Show a key back in full: the page shows only that one is kept.
- Use it for anything but first-run setup.
