# TicketStub

## Purpose

A wave's 14-day test (#115), in a dashed frame with its `Stamp`. Small on
the front page (side by side, in `TicketStubs`), large on the topic page
with the day ticks and the test's hash. Stamped on the topic page (#151),
the large stub also gives the verdict's reason, who ruled and when, and,
after a revision, each earlier ruling struck through (ADR 0013). Not an
island.

## Design

- `design/system/components/TicketStub/README.md`, boards 01
  (`design/boards/Front2.dc.html`, the small stubs) and 03
  (`design/boards/Topic2.dc.html`, the large one).
- Tokens: `ink`, `ink-2`, `blue`, `rule-dashed`, `radius-none`,
  `space-3` to `space-5`, the `kicker`, `section` and `small` type styles,
  `--phone-section-size`. From `src/tokens/supplement.ts`: `STUB` (the
  ticks' 312px width) and the stamp's `STAMP` wobble.
- The large stub's test is section size (32px on phones), not the board's
  34px, which no type style has; the small one's is `kicker` (22px).
- The stamped large stub: `design/boards/TopicStates2.dc.html` (board 44).
  The reason is body text in `ink`; the earlier rulings and the line on who
  ruled are the small lines in `ink-2`; a struck ruling is `<s>`. Departures
  from board 44 (a reference sheet): the stamp stays above the test, as on
  board 03, where the sheet sets it at the right; the sheet's sentence "The
  stamp replaces Due" says the stub is otherwise board 03's. A revised
  verdict's stamp is its new outcome, with "Revised" in the line on who
  ruled, as on the front page and the track record (`Ledger`'s SPEC):
  `design/system/README.md` says the stamp reads "Revised", but the
  TicketStub README has six stamps and that is not one. The sheet's second
  sentence after "Ruled by the desk on …", that the call was written by the
  summary model on a date and has not been edited since, is left out: the
  locked test is shown word for word with its hash already, and the page
  that renders the stub decides what it says beside a withdrawn summary.
- The pointer's target (#141): the wave's name (the link) keeps its look and
  takes a hit area at least `control-min-height` each way, an `::after`
  inset by `--control-hit-inset` (`CONTROL.hitInset`).

## Props

- `size`: `small` (the default) or `large`.
- `stamp`: the `Stamp`'s props.
- `criterion`: the locked test, word for word, with its language.
- `topic`: the wave's name, its language and its page.
- `progress`: the day, the days, and their text ("Day 7 of 14"); a large
  stub draws a tick per day.
- `reason`: the verdict's reason, with its language.
- `earlier`: the rulings a revision replaced, oldest first: each one's id
  (its key), `label` ("Ruled Nov 16, changed Nov 18:"), `outcome`
  ("Undecided.") and `reason` with its language; struck through.
- `note`: a line after the progress (the lock note, "Confirmed Nov 26", or
  "Ruled by the desk on Nov 20.").
- `hash`: the large stub's last line, the test's hash and registration.

All text is finished text in the page's language, except `criterion`,
`topic`, `reason` and an earlier ruling's `reason`, which carry their own.

## States

- `default`: the front page's small stub, due.
- `stamped`: a small stub with a confirmed verdict.
- `large`: the topic page's stub with ticks, lock note and hash.
- `verdict`: board 44's stamped large stub: Hit, the reason, who ruled.
- `revised`: a large stub whose verdict was revised: the new outcome, the
  earlier ruling struck through with when it was made and changed.
- `long`: a long test and topic name.
- `zh`: a large stub in Chinese; `ja`: a small one in Japanese.

## Do not

- Edit or shorten `criterion`: it is the text locked when the wave formed
  (invariant 5).
- Show a hit rate next to it: none is shown before a verdict exists.
- Drop an earlier ruling of a revised verdict: it stays, struck through
  (ADR 0013).
- Put the stubs of a page side by side by hand: use `TicketStubs`.
