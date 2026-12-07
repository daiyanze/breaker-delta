# Ledger

## Purpose

The track record's rows (#131), one wave each: its stamp, the test as it was
locked, the wave, the evidence and the dates. Used twice on `/record`, for
the ledger and for the overdue tests. Not an island: the rows past the first
six are in a `<details>`.

## Design

- `design/boards/Record2.dc.html` (board 06, before any verdict),
  `design/boards/Record2Done.dc.html` (07) and
  `design/boards/Record2Mobile.dc.html` (08); the row's parts and the stamps
  from `design/system/components/TicketStub/README.md`.
- Tokens: `ink`, `ink-2`, `blue`, `hair`, `space-1` to `space-6`,
  `rule-thin`, the `small` type style. From `src/tokens/supplement.ts`:
  `LEDGER` (the columns, the test's size and the sentence's), `LEDGER_ROWS`
  (6), `CJK` (the test in Chinese and Japanese), `PAGE_HERO` (the sentence's
  measure). The button is `Button`'s class on the `<summary>`.
- A test's role has no type style, so its size is the boards' (24px, 20px on
  phones).
- Departures from the boards:
  - On phones a row is two lines (issue 131): the stamp with the dates at
    its right, then the test. Board 08 draws the dates on a third line.
  - A row with a verdict gives its due date as well as when it was confirmed
    (issue 131); the boards drop it.
  - A revised verdict stays, struck through (ADR 0013); no board shows one.
    Its stamp is the new outcome and a date says "Revised", as on the front
    page's stubs: `design/system/README.md` says the stamp reads "Revised",
    but the TicketStub README has six stamps and that is not one.
  - Open, the button reads "Show fewer" and stays above the rows it opened;
    the boards draw it closed only.
  - From 960 to 1179 wide the dates are under the test, since the
    boards' three columns do not fit beside the rail.
  - "Get the ledger as JSON" is left out: the site has no such route (#68).
  - Gaps and padding off the spacing scale use the nearest token.
- The pointer's target (#141): the topic link keeps its look and takes a hit
  area at least `control-min-height` each way, an `::after` inset by
  `--control-hit-inset` (`CONTROL.hitInset`).

## Props

- `id`: the band's id. `name`, `note`: its heading and sentence.
- `rows`: each row's `id` (its key), `stamp` (kind and label), `criterion`
  (the locked test, word for word, with its language), `topic` (the wave's
  name and page), `evidence`, `earlier` (revised verdicts) and `dates`, in
  the order they show.
- `empty`: the sentence in place of the rows when there is none.
- `more`: the button's text while folded and while open. Without it no row
  is folded.
- `open`: start unfolded, for the catalog; pages leave it out.

All text is finished text in the page's language, except `criterion`,
`topic`, `evidence` and an earlier verdict's `reason`, which carry their own.

## States

- `default`: the six stamps, one row each.
- `folded`, `open`: eight rows, two of them under the button.
- `revised`: a verdict and the one it revises.
- `overdue`: one overdue row. `empty`: the sentence in its place.
- `long`: a long stamp, test, name, evidence and dates; a name with no
  space to break at.
- `zh`, `ja`: each language's own text, one row of it long.

## Do not

- Edit or shorten `criterion`: it is the text locked when the wave formed
  (invariant 5).
- Fold the overdue rows: they are listed in the open.
- Make a stamp loud here: the ledger uses the plain due stamp (TicketStub
  README).
