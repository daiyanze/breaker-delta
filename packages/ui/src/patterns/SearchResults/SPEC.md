# SearchResults

## Purpose

The search page's results (#142): a band per section, Waves, Echoes and
Sources, each a list of rows that are links, with the matched words on a
yellow ground. Used by the search page in `apps/web` under `SearchBox`. Not
an island.

## Design

- Boards 26 (`design/boards/Search2.dc.html`) and 27
  (`design/boards/Search2Mobile.dc.html`), the three bands under the box;
  `design/system/components/Headline/README.md` for a wave going out
  (`ink-2`, weight 500) and the red number of a wave formed today.
- Each section is a `Band`; the first opens under `rule-heavy`, as board 26
  draws it under the box. An echo's and a source's tile is `SourceTile`'s
  markup (`tile.tsx`), outlined and small, as the board's tiles draw in the
  text's colour; a source's name goes in with its marks (`Tile`'s
  `marked`).
- Tokens: a wave's title is `headline-3` on desktop (its usage: a wave going
  out drops to weight 500; board 26 draws 30px at line 1.15, the token's
  line is 1.1), an echo's `clip-headline` (its usage names clippings and
  classifieds; board 26 draws its size, line and weight); the meta line
  `small` in `ink-2`; a mark `sun` behind `on-sun`; `rule-thin` in `hair`
  between rows, `rule-dashed` around the flat tag, `space-1` to `space-5`.
- From `src/tokens/supplement.ts`, `SEARCH`: the phone title sizes
  (`wavePhone` 22px, `echoPhone` 20px), the number (`number`,
  `numberLine`), a mark's padding (`mark`), the name column and the text's
  starting width (`source`, `textBasis`, and `queryBasis` for a wave's
  text), and the hovered title's underline (`underline`,
  `underlineOffset`).
- Board 26 gaps of 28px and 20px are `space-5` (24px), the nearest token.
  On phones (board 27) the name sits above the text; from the two-column
  breakpoint it is a column of its own.

## Props

- `sections`: in the order to show them, each with `id`, `name` and `note`
  (the band's), `rows`, `empty` (what it says with no row), and optionally
  `more` (one link, a `Button`, "Show 28 more echoes") and `after` (a
  sentence after the rows). All finished text in the page's language.
- A row is one of three kinds, each with its `href` (an echo's may be left
  out when its address is not a web address; the row is then not a link)
  and a `meta` line:
  - `wave`: `title` (text, language, marks), and `state`: `up` with
    `height` and `formedToday`, or `flat` with `tag`, the text in the
    number's place.
  - `echo`: `source` (name and generic icon kind) and `title`, the source's
    own words in their own language, with marks.
  - `source`: `name` with marks (no language: a group's name has none),
    `sourceKind`, and `text`, the description in the page's language, with
    marks.
- Marks are ranges in UTF-16 code units, as the read contract's `matches`
  give them. They are sorted and merged; one that does not fit its text is
  left out (`markedParts`).

## States

- `default`: board 26's sample, "chipmaker": three waves (one formed today,
  one flat), three echoes (one with no mark) and the link to the rest, one
  source.
- `echoes`: the Echoes filter: one section, six rows, no link, and the note
  that more matched than are listed.
- `empty`: a filter with nothing in it: the section's one sentence.
- `long`: a word wider than any column in every title and name, and heights
  in four digits, to show that rows break the word and never scroll.
- `zh`, `ja`: each language's own text, a title with no tracking.

## Do not

- Mark a word in a page: pass the query layer's ranges.
- Write an echo's title in the page's language: it is the source's own.
- Use it for a list that is not search results: it marks words.
- Pass raw HTML; the text is escaped by the renderer.
