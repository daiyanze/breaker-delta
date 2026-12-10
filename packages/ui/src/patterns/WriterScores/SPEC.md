# WriterScores

## Purpose

"By summary writer" on the track record (#131): what each summary writer
wrote and its own hit rate, as text over a bar. Used on `/record`. Not an
island.

## Design

- `design/boards/Record2Done.dc.html` (board 07),
  `design/boards/Record2Mobile.dc.html` (08), and
  `design/boards/Record2.dc.html` (06) for the sentence in the list's place.
- Tokens: `ink`, `hair`, `space-2`, `space-4`. From
  `src/tokens/supplement.ts`: `LEDGER` (the list's width, the bar's height,
  the sentence's size), `PAGE_HERO` (the sentence's measure).
- The bar is an SVG, so its length is an attribute and no style.
- Departures from the boards: the bar is hidden from screen readers (the
  boards name it "73 percent"), since the line above it says the same; gaps
  off the spacing scale use the nearest token. A writer with no rate among
  writers that have one is not drawn on a board: its line says so, with no
  bar.

## Props

- `id`: the band's id. `name`, `note`: its heading and sentence.
- `writers`: each writer's `name` as stored, `detail` (finished text in the
  page's language, from its separator on) and `percent`, left out while the
  writer has no rate.
- `empty`: the sentence in place of the list when `writers` is empty.

## States

- `default`: board 07's two writers.
- `ends`: 100%, 0%, and a writer with no rate.
- `empty`: board 06, before any verdict.
- `long`: a model name longer than a phone is wide.
- `zh`, `ja`: each language's own text, with a long name.

## Do not

- Pass a `percent` of 0 for "no rate": leave it out.
- Rename or shorten a writer: the name is the stored one.
