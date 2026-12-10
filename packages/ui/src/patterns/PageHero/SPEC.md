# PageHero

## Purpose

The header the list pages share (#133): a large title on the left, a
paragraph of explanation on the right, a row of filters under them. Made
for Changes (#134), Echoes (#135) and Sources (#136), which place it; no
page uses it yet. Server-rendered, not an island. The design also names it
for the track record, About and the source detail page, whose boards add
parts that are not built here.

## Design

- `design/system/components/PageHero/README.md`: the title in `display` at
  weight 900, clamp(56px, 7.6vw, 116px) on desktop and 52px on phones; the
  explanation 22px (19px on phones) in `ink-2`, at most 30em wide; the two
  stack when there is not enough width, and the filters wrap.
- Boards 11 to 16: `design/boards/Changes2.dc.html` and
  `design/boards/Changes2Mobile.dc.html`, `design/boards/Echoes2.dc.html`
  and `design/boards/Echoes2Mobile.dc.html`,
  `design/boards/Sources2.dc.html` and
  `design/boards/Sources2Mobile.dc.html`. From them: the title's and the
  text's line heights and the title's tracking, and the two columns' widths
  (480px and 380px), which set when the parts stack.
- All of these are `PAGE_HERO` in `src/tokens/supplement.ts`
  (`--page-hero-*`): the type scale has no style for a page title or its
  explanation.
- The parts stack when the header is narrower than both columns and the gap
  between them (480 + 72 + 380 = 932px; more when a word of the title is
  wider than 480px), by wrapping; the sizes switch at the two-column
  breakpoint. A title word is broken only when it is wider than the header
  itself (the boards' title would overflow a phone there). A long word of
  the text is broken inside its column, where the boards' would widen it.
- Spacing takes tokens: `space-8` (72px; `tokens.json`: "左栏与右栏的
  间距") between the parts where the boards have 64px, `space-4` when
  stacked; above the filters `space-6` (32px) on desktop and `space-5`
  (24px) on phones where the boards have 28px and 20px, so the title's
  descenders stay clear of the first row; around the header `space-7` above
  and `space-6` below where the boards have 48px and 40px, and `space-5`
  above and below on phones where they have 28px.
- `preview.html` sets the title at 84px, the text at 20px and narrower
  columns (380px and 320px), in a card; the README's sizes and the boards'
  columns are used.
- A Chinese or Japanese title: line height 1.16 and no tracking
  (`design/system/README.md`, "标题行高 1.16 到 1.3，字距 0"). On a Chinese or
  Japanese page the page's own rules (#147, `src/styles/base.css`) set the
  text around it.
- The filters are the `Filters` primitive (`src/primitives/Filters`).

## Props

- `title`: the page's `h1`, a sentence or a question, finished text in the
  page's language.
- `text`: the explanation, finished text.
- `filters`: the `Filters` props: the row's accessible name and each
  filter's ready `href`, label and whether it is `current`. The page builds
  each URL, with whatever else its query holds. Left out on a page without
  filters (Sources, boards 15 and 16).

## States

- `default`: board 11's title, text and eight filters, the first current.
- `echoes`: board 13's seven filters, the third current, each URL keeping a
  search beside the filter.
- `no-filters`: board 15's header: the title and the text alone.
- `long`: a title with a word wider than its column on desktop, where the
  parts stack, and wider than a phone, where it breaks; a long text, and
  twelve filters, some longer than a row on a phone.
- `zh`, `ja`: board 11's header in each language.
- `long-zh`, `long-ja`: a long title and text and twelve filters, some long.

## Do not

- Put it on a page whose `Masthead` has `heading`: the page would have two
  `h1`.
- Filter in place with script: each filter is a link to its own URL.
- Build a filter's URL here, or pass one that drops the rest of the query.
- Add a figure row, a breadcrumb or an icon here: the boards that have them
  are other issues'.
