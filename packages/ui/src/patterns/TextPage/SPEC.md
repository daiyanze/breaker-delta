# TextPage

## Purpose

One template for long text pages (#150): a large title with a one-sentence
summary, the date the text was last updated, then sections, each a small
heading in the left column and the text in the right, stacked on phones.
Used by the site's `/privacy` and `/terms` pages. Server-rendered, not an
island.

## Design

- `design/boards/Privacy2.dc.html`, `design/boards/Privacy2Mobile.dc.html`
  and `design/boards/Terms2.dc.html` (boards 41 to 43).
- The header is `PageHero` (`design/system/components/PageHero/README.md`):
  the title in `display` at weight 900, the summary in `ink-2` at most 30em
  wide, beside the title on desktop and under it on phones.
- Each section is a `Band` (`design/system/README.md`, "版式"): the heading
  in the `section` style in the rail (32px on phones), the text in the
  right column; on phones the rail is a heading above the text. The first
  band has a `rule-heavy` rule on top, as the boards draw it.
- The date line: `small` in `ink-2`.
- The text: `body`, paragraphs and lists at most 36em of their own size
  wide (the boards and the issue), lists inset 1.2em; both are `TEXT_PAGE`
  in `src/tokens/supplement.ts` (`--text-page-*`).
- A table (the docs site's first page, not on the boards): rows split by
  `rule-thin` lines in `hair`, the heading row's in `ink`; headings in
  `ink-2` at `small`; cells padded `space-2` by `space-4`; the first cell of
  a row a row heading, in bold. It scrolls sideways in its frame on a
  narrow screen.
- Code, inline or a block (#563, not on the boards): the browser's code
  face, since the tokens name no monospace family (as in `LandingCall`), at
  the `body` size. A block sits in a `rule-thin` frame in `ink`, padded
  `space-3` by `space-4`, and scrolls sideways rather than wrap; it takes
  focus so the keyboard can scroll it. A swipe that reaches its end, or a
  table's, stops there (`overscroll-behavior-x: contain`), so the page
  does not move sideways with it. Given copy words (`textBlock`'s
  third argument, the docs site), a block has a bar above it in the same
  frame, its `CopyLink` copying the block's text at the end.
- Syntax highlighting (the docs site): a block given `parts` colours them
  by kind, `keyword` in `code-keyword` (a command, a section), `string` in
  `code-string`, `literal` in `code-literal` (a number, `true`, `null`),
  `name` in `blue` (a flag, a variable, a key) and `comment` in `ink-2`,
  italic; the rest is `ink`. The tokens hold 4.5:1 on `paper` in both
  themes. The parts are worked out before the page is made (the docs
  site's generator), so the page runs no script for them.
- A note (the docs site, not on the boards): its paragraphs on `tint`
  padded `space-3` by `space-4`, behind a `rule-heavy` line in `blue`; a
  warning's line is `sun`, the highlight.
- Where this differs from the boards: the text is `body` (17px at 1.55, the
  design system's "默认正文"; on Chinese and Japanese pages 16px at 1.75),
  not the boards' 18px at 1.6, which no token names. The boards' 14px
  between blocks and 6px between list items take `space-3` and `space-2`.
  The spacing around the header is `PageHero`'s, and the date line has
  `space-6` under it on desktop and `space-5` on phones, where the boards
  have 40px and 28px. The boards' "Draft wording, to be checked by a lawyer
  before launch" after the date is not part of the template: the page
  passes only the date line.

## Props

- `title`: the page's one `h1`.
- `summary`: one sentence beside the title.
- `updated`: `{ label, date, text }`: the words before the date ("Last
  updated"), the day as `YYYY-MM-DD` for `<time datetime>`, and the date as
  written in the page's language.
- `sections`: each `{ id, heading, body }`. `id` is unique on the page (the
  heading's id is `band-<id>`); `body` is blocks in order: a paragraph,
  `{ list }` of items (`ordered: true` numbers them), `{ code, parts? }`, a
  code block whose lines are kept as written (`parts`: the same text in
  order, each a string or `{ text, kind }`), or `{ table: { head, rows } }`, a
  table whose first cell in each row names the row (the docs site's
  comparisons), or `{ note, tone? }`, paragraphs set apart (`tone:
  "warning"` for what costs money or breaks). A paragraph or an item is a
  string, or parts in order: a string, `{ text, href }` for a link,
  `{ text, strong: true }` for bold (the lead of a list item), `{ text,
  code: true }` for code (#563, the docs site's commands, settings and
  file names).

All text is finished text in the page's language.

## States

- `default`: board 41's privacy page, shortened: a paragraph, a list with
  bold leads, and a paragraph with a link.
- `terms`: board 43's terms page, shortened: paragraphs only.
- `long`: a long title, summary, heading and paragraph, and a list with a
  long email address, so the wrapping is in the shot.
- `docs`: a docs site page (#563): inline code, a highlighted code block
  with a comment and a line long enough to scroll sideways on a phone, a note, a numbered list, and
  a table of four columns, wider than a phone.
- `zh`, `ja`: each language's own text, where the text's size and line
  height are the page's own.

## Do not

- Pass raw HTML in the text, or a heading inside it: a section has one
  heading, the band's.
- Widen the text past the measure, or add a second column of text.
- Put a filter, an illustration or a form on it: a page that needs them is
  another component.
