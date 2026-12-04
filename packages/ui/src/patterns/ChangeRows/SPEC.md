# ChangeRows

## Purpose

The Changes page's list (#134): one `Band` per run, newest first, with the
run's time as the band's name and how many changes it brought under it,
then the run's `ChangeRow`s; at the end the button to earlier runs. With no
run, one sentence in their place. Used on `/changes`. Not an island.

## Design

- Boards 11 (`design/boards/Changes2.dc.html`) and 12
  (`design/boards/Changes2Mobile.dc.html`): the runs under the page's
  header, "Show earlier editions" under them;
  `design/system/components/ChangeRow/README.md` ("按每次运行分组", a
  `hair` rule between rows).
- Tokens: `ink`, `hair`, `rule-thin`, `space-1`, `space-5`, `space-7`,
  `space-8`, the `Band` and the `Button`. From `src/tokens/supplement.ts`:
  `PAGE_HERO.measure` (the empty sentence's width).
- Departures from the boards:
  - The run's time is the band's name in the `section` style (italic, 38px,
    32px on phones), the design system's style for a name in the rail. The
    boards draw it 64px (44px on phones), upright and black, a size no
    token has.
  - Every band opens with the `Band`'s thin rule; board 11 draws the first
    one heavy.
  - "Choose what shows on this page", beside the button on board 11, is
    left out: there is no page for it yet.
  - No board draws the page with no run; its one sentence is the agent's,
    and #137 (empty states) may replace it.

## Props

- `runs`: each run's `id` (the band's id), `name` (its time), `note` (how
  many changes, finished text) and `rows` (`ChangeRow` props with an `id`).
- `empty`: the sentence in place of the runs when there is none.
- `earlier`: the button's href and text; left out when there is no earlier
  run.

All text is finished text in the page's language, except each row's title
and detail, which carry their own.

## States

- `default`: board 11's four runs and the button.
- `last`: the last two runs, with no button.
- `empty`: no run, the sentence.
- `long`: a long note, title and button text.
- `zh`, `ja`: each language's own text.

## Do not

- Reorder the runs or their rows: they come newest first from the read
  contract.
- Show a run with no row: the read contract never has one.
