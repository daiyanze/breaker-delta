# DocsPage

## Purpose

A page of the docs site (`apps/docs`, ADR 0028 and its amendment of
2026-12-13): the three-column layout of open-source docs sites. The list
of every page in groups on the left, the page in the middle (its group,
title, summary, date, sections and links to the previous and next page),
the page's own contents on the right. Server-rendered, not an island: on
narrow screens the side columns fold into disclosures that open without
JavaScript.

## Design

- `design/system/components/DocsPage/README.md`, with the owner's chosen
  mockups `mockup-desktop.png` and `mockup-phone.png` (2026-12-13). No
  board draws it.
- Widths: `DOCS_PAGE` in `src/tokens/supplement.ts` (`--docs-page-nav`,
  `--docs-page-toc`); the right column from `THREE_COLUMNS_FROM`, the left
  from `TWO_COLUMNS_FROM`.
- Type: the title `headline-2` (`headline-3` on phones), a section heading
  `clip-headline`, the summary `lead-body` in `ink-2`, the group above the
  title and the group names in the left column `label` (the first in
  `red`, the others in `ink-2`), the lists and the date `small`. The text
  is `TextPage`'s (`textBlock`), at most `--text-page-measure` wide.
- The first page's cards: one column on phones, two from
  `TWO_COLUMNS_FROM`, in a `rule-thin` `hair` frame padded `space-4`, the
  page's name in `blue` and bold over its summary in `small` `ink-2`; under
  the pointer the frame is `ink` on `tint`. They are what the open-source
  docs sites' first pages lead with (`mockup-home.png`).
- A page of numbered sections ("1. Get the code") has its steps as a row
  of links under its header, from two on: each the number in bold
  `paper` on `ink`, then the name in `small`, in a `rule-thin` `hair`
  frame a control high (`ink` on `tint` under the pointer). Stripe's and
  Cloudflare's deploy guides lead with such a row (`mockup-steps.png`).
- The contents follow the reader (`DocsToc.island.tsx`): the entry of
  the section being read, the last heading past a quarter of the window,
  has `aria-current="location"`, a `rule-heavy` `blue` line, `ink` and
  bold. Without JavaScript no entry is marked.
- Search: a box over the list of pages (above the list's disclosure on
  phones), a `rule-thin` `ink` field a control high, its text at `body`
  size (16px or more, so iOS Safari does not zoom in on focus), beside a secondary
  `Button`, in a `<search>` landmark; a plain GET, so a search is a page.
  A result is a link a control high between `hair` rules: the page's name
  in bold `blue`, "›" and the section's name in `ink`, over a line of its
  text in `small` `ink-2`, the matched words on `sun`.
- Colours: the current page on `tint` with a `rule-heavy` line in `blue`;
  the contents' entries in `ink-2`; rules in `hair`; the previous and next
  links in a `rule-thin` `ink` frame. Spacing from `space-1` to `space-7`.

## Props

- `title`, `summary`: the page's one `h1` and the sentence under it.
- `group`: the name of the page's group, shown above the title.
- `updated`: `{ label, date, text }`, as `TextPage`'s.
- `sections`: `TextSection`s, as `TextPage`'s; a section's `id` is its
  heading's `id`, so `#<id>` links to it.
- `textLang`, `notice`: for an untranslated page, the text's language and
  one line above it saying so.
- `nav`: `{ label, menu, groups }`: the list's accessible name, the phone
  disclosure's button text, and the groups, each `{ label, links }`, a
  link `{ href, label, current? }`.
- `cards`: `{ label, items }`, the first page's ways in: a heading ("Where
  to start") and a card per page, `{ href, title, text }`, the page's name
  and its summary.
- `copy`: `{ label, copied, failed }`, the words of each code block's copy
  button; without them a block has none.
- `steps`: the row of steps' accessible name ("Steps"); without it, or
  with fewer than two numbered sections, there is no row.
- `search`: `{ action, label, button, query? }`: where the form goes, the
  box's accessible name and placeholder, the button's text, and the query
  a search page shows in the box.
- `results`: `{ label, empty, items }`, a search page's results: a
  heading, the line shown when none matched, and each `{ href, page,
  section?, text }`, `text` parts of plain strings and `{ mark }`.
- `updated` may be left out (the search page has no date).
- `contents`: the contents' heading and accessible name ("On this page").
- `pager`: `{ label, prev?, next? }`, each `{ href, label, kicker }`, the
  kicker the word above the page's name ("Previous", "Next").

All text is finished text in the page's language.

## States

- `default`: the Cloudflare page in English: four groups, four sections,
  both neighbours, a warning, two numbered steps in the row and code
  blocks with copy buttons.
- `search`: a search page with two results, its words marked; no
  contents, date or neighbours.
- `searchNone`: a search page where nothing matched.
- `first`: the docs' first page: its cards, one section, no previous page.
- `untranslated`: an English page on the Chinese site, with the notice and
  the text marked `lang="en"`.
- `zh`, `ja`: each language's own text, where the headings' and the text's
  sizes are the language's own; the Japanese page has no next page.

## Do not

- Pass raw HTML in the text, or headings inside a section: a section has
  one heading.
- Put the site's masthead or footer inside it: the page puts them around it.
- Add a fourth column, or a list of pages that is not the docs' own.
